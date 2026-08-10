from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from app.core.limiter import limiter
from typing import List

from app.database.session import get_db
from app.auth.router import get_current_user
from app.models.user import User, UserStats, InventoryItem
from app.schemas.user import (
    ProgressionResponse, 
    ClassSelectionRequest, 
    XPRewardRequest, 
    InventoryRewardRequest,
    InventoryItemResponse,
    LeaderboardResponse
)

router = APIRouter()

# ── Level thresholds: cumulative XP needed to reach each level ──
LEVEL_THRESHOLDS = {
    1: 0, 2: 250, 3: 600, 4: 1000, 5: 1600,
    6: 2500, 7: 3500, 8: 5000, 9: 7000, 10: 10000,
}

# ── Rank thresholds: based on total XP ──
RANK_THRESHOLDS = [
    (0,    "Novice"),
    (501,  "Explorer"),
    (1501, "Adept"),
    (3001, "Master"),
    (5001, "Grandmaster"),
]

def calculate_level(total_xp: int) -> int:
    level = 1
    max_level = max(LEVEL_THRESHOLDS.keys())
    for lv in range(2, max_level + 1):
        if total_xp >= LEVEL_THRESHOLDS[lv]:
            level = lv
        else:
            break
    # Beyond defined thresholds, extrapolate
    if total_xp >= LEVEL_THRESHOLDS[max_level]:
        excess = total_xp - LEVEL_THRESHOLDS[max_level]
        level = max_level + excess // 3000
    return level

def calculate_rank(total_xp: int) -> str:
    rank = "Novice"
    for min_xp, rank_name in RANK_THRESHOLDS:
        if total_xp >= min_xp:
            rank = rank_name
    return rank

@router.get("/me", response_model=ProgressionResponse)
def get_progression(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    stats = current_user.stats
    if not stats:
        stats = UserStats(user_id=current_user.id)
        db.add(stats)
        db.commit()
        db.refresh(stats)
        
    return ProgressionResponse(
        stats=stats,
        inventory=current_user.inventory
    )

@router.post("/class", response_model=ProgressionResponse)
def set_player_class(
    request: ClassSelectionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    stats = current_user.stats
    if not stats:
        stats = UserStats(user_id=current_user.id)
        db.add(stats)
    
    if stats.player_class:
        raise HTTPException(status_code=400, detail="Class is already set.")
        
    stats.player_class = request.player_class
    db.commit()
    db.refresh(stats)
    
    return ProgressionResponse(
        stats=stats,
        inventory=current_user.inventory
    )


@router.post("/xp", response_model=ProgressionResponse)
@limiter.limit("30/minute")
def add_xp(
    request_obj: Request,
    request: XPRewardRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    stats = current_user.stats
    if not stats:
        stats = UserStats(user_id=current_user.id)
        db.add(stats)
    
    # Security: Clamp XP to prevent client-side exploits
    MAX_SINGLE_REWARD = 300
    clamped_amount = max(0, min(request.amount, MAX_SINGLE_REWARD))
    stats.total_xp += clamped_amount
    
    # Use centralized level/rank calculators
    new_level = calculate_level(stats.total_xp)
    
    if new_level > stats.current_level:
        stats.current_level = new_level
    stats.rank = calculate_rank(stats.total_xp)
    
    # Log gain_xp event
    from app.models.analytics import AnalyticsEvent
    import json
    xp_event = AnalyticsEvent(
        user_id=current_user.id,
        event_type="gain_xp",
        details=json.dumps({"amount": clamped_amount})
    )
    db.add(xp_event)
        
    db.commit()
    db.refresh(stats)

    from app.core.cache import cache_invalidate
    cache_invalidate("leaderboard_cache")

    return ProgressionResponse(
        stats=stats,
        inventory=current_user.inventory
    )

@router.post("/inventory", response_model=ProgressionResponse)
def add_inventory_item(
    request: InventoryRewardRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Ensure stats exist
    stats = current_user.stats
    if not stats:
        stats = UserStats(user_id=current_user.id)
        db.add(stats)
        db.commit()
        db.refresh(stats)

    # Check if user already has it
    existing = db.query(InventoryItem).filter(
        InventoryItem.user_id == current_user.id,
        InventoryItem.item_id == request.item_id
    ).first()
    
    if not existing:
        new_item = InventoryItem(user_id=current_user.id, item_id=request.item_id)
        db.add(new_item)
        db.commit()
        
    # Refresh user to get updated inventory
    db.refresh(current_user)
    
    return ProgressionResponse(
        stats=current_user.stats,
        inventory=current_user.inventory
    )

@router.get("/leaderboard", response_model=LeaderboardResponse)
def get_leaderboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    from datetime import datetime
    from sqlalchemy.orm import joinedload
    from app.schemas.user import LeaderboardEntrySchema
    from app.core.cache import cache_get, cache_set

    cached_data = cache_get("leaderboard_cache")
    if cached_data:
        # Mark is_current_user correctly on cached payload
        entries = []
        for item in cached_data["entries"]:
            item_copy = dict(item)
            item_copy["is_current_user"] = (item_copy["user_id"] == current_user.id)
            entries.append(LeaderboardEntrySchema(**item_copy))
        return LeaderboardResponse(
            entries=entries,
            last_updated=datetime.fromisoformat(cached_data["last_updated"])
        )
    
    # Query top 50 users based on total_xp with eager loading (eliminates N+1 queries)
    top_stats = (
        db.query(UserStats)
        .options(
            joinedload(UserStats.user).joinedload(User.inventory),
            joinedload(UserStats.user).joinedload(User.regions)
        )
        .order_by(UserStats.total_xp.desc())
        .limit(50)
        .all()
    )
    
    entries = []
    cache_entries = []
    rank = 1
    now = datetime.now()

    for stat in top_stats:
        user = stat.user
        if not user:
            continue
        
        artifacts_count = len(user.inventory) if user.inventory else 0
        regions_count = len([r for r in user.regions if r.status == 'completed']) if user.regions else 0
        
        entry_dict = {
            "rank": rank,
            "user_id": user.id,
            "username": user.username,
            "level": stat.current_level,
            "total_xp": stat.total_xp,
            "streak": stat.streak_days,
            "artifacts_collected": artifacts_count,
            "regions_completed": regions_count,
            "is_current_user": (user.id == current_user.id)
        }
        entries.append(LeaderboardEntrySchema(**entry_dict))
        cache_entries.append(entry_dict)
        rank += 1
        
    cache_set("leaderboard_cache", {
        "entries": cache_entries,
        "last_updated": now.isoformat()
    }, ttl_seconds=300)

    return LeaderboardResponse(
        entries=entries,
        last_updated=now
    )

@router.post("/claim-daily", response_model=ProgressionResponse)
def claim_daily_reward(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    from datetime import datetime, timezone
    import json
    from app.models.analytics import AnalyticsEvent
    
    stats = current_user.stats
    if not stats:
        stats = UserStats(user_id=current_user.id)
        db.add(stats)
        db.commit()
        db.refresh(stats)

    now = datetime.now(timezone.utc)
    
    # Check if user can claim (>21 hours since last claim)
    if stats.last_claimed_at:
        # Normalize timezone to compare
        last_claimed = stats.last_claimed_at
        if last_claimed.tzinfo is None:
            last_claimed = last_claimed.replace(tzinfo=timezone.utc)
            
        hours_since = (now - last_claimed).total_seconds() / 3600
        if hours_since < 21:
            raise HTTPException(
                status_code=400,
                detail=f"Too early to claim. Wait {round(21 - hours_since, 1)} more hours."
            )
    
    # Check if streak is broken (>48h since last claim)
    if stats.last_claimed_at:
        last_claimed = stats.last_claimed_at
        if last_claimed.tzinfo is None:
            last_claimed = last_claimed.replace(tzinfo=timezone.utc)
            
        if (now - last_claimed).total_seconds() > 48 * 3600:
            stats.daily_streak = 0  # Reset streak
    
    # Increment streak and total login days
    stats.daily_streak += 1
    stats.total_login_days = (stats.total_login_days or 0) + 1
    stats.last_claimed_at = now
    
    # Calculate XP reward based on streak day (capped at 7-day cycle)
    cycle_day = ((stats.daily_streak - 1) % 7) + 1
    DAILY_XP = {1: 25, 2: 50, 3: 75, 4: 100, 5: 125, 6: 150, 7: 250}
    xp_reward = DAILY_XP.get(cycle_day, 25)
    
    # Award XP
    stats.total_xp += xp_reward
    new_level = calculate_level(stats.total_xp)
    if new_level > stats.current_level:
        stats.current_level = new_level
    stats.rank = calculate_rank(stats.total_xp)
    
    # Log analytics event
    event = AnalyticsEvent(
        user_id=current_user.id,
        event_type="daily_reward_claimed",
        details=json.dumps({
            "day": cycle_day,
            "xp_awarded": xp_reward,
            "streak": stats.daily_streak,
            "total_login_days": stats.total_login_days
        })
    )
    db.add(event)
    
    db.commit()
    db.refresh(stats)
    
    return ProgressionResponse(
        stats=stats,
        inventory=current_user.inventory
    )

from pydantic import BaseModel

class PlacementTestRequest(BaseModel):
    score: int

@router.post("/placement-test", response_model=ProgressionResponse)
def process_placement_test(
    request: PlacementTestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    score = max(0, min(10, request.score))
    
    if score >= 8:
        unlocked_region_ids = [
            "variables-forest", "data-types-valley", "loops-desert",
            "functions-mountain", "collections-kingdom", "oop-citadel"
        ]
        bonus_xp = 1200
    elif score >= 5:
        unlocked_region_ids = ["variables-forest", "data-types-valley", "loops-desert"]
        bonus_xp = 500
    else:
        unlocked_region_ids = ["variables-forest"]
        bonus_xp = 100

    from app.models.progression import RegionProgress
    for r_id in unlocked_region_ids:
        rp = db.query(RegionProgress).filter(
            RegionProgress.user_id == current_user.id,
            RegionProgress.region_id == r_id
        ).first()
        if not rp:
            rp = RegionProgress(user_id=current_user.id, region_id=r_id, status="completed", boss_defeated=True)
            db.add(rp)
        else:
            rp.status = "completed"
            rp.boss_defeated = True

    stats = current_user.stats
    if not stats:
        stats = UserStats(user_id=current_user.id)
        db.add(stats)

    stats.total_xp += bonus_xp
    stats.current_level = calculate_level(stats.total_xp)
    stats.rank = calculate_rank(stats.total_xp)

    from app.models.analytics import AnalyticsEvent
    import json
    db.add(AnalyticsEvent(
        user_id=current_user.id,
        event_type="placement_test_completed",
        details=json.dumps({"score": score, "unlocked_regions": unlocked_region_ids, "bonus_xp": bonus_xp})
    ))

    db.commit()
    db.refresh(stats)

    return ProgressionResponse(
        stats=stats,
        inventory=current_user.inventory
    )


@router.get("/profile/{username}")
def get_public_profile(username: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == username).first()
    if not user:
        raise HTTPException(status_code=404, detail="Player profile not found")
    
    stats = user.stats
    total_xp = stats.total_xp if stats else 0
    level = stats.current_level if stats else 1
    rank = stats.rank if stats else "Novice"
    streak = stats.streak_days if stats else 0
    player_class = stats.player_class if stats else "Pyromancer"

    inventory = [{"item_id": i.item_id, "acquired_at": i.acquired_at.isoformat() if i.acquired_at else None} for i in user.inventory]

    return {
        "username": user.username,
        "player_class": player_class,
        "total_xp": total_xp,
        "level": level,
        "rank": rank,
        "streak_days": streak,
        "inventory": inventory,
        "created_at": user.created_at.isoformat() if user.created_at else None
    }



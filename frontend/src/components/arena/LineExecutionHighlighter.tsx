import React, { useEffect, useRef } from 'react';
import type * as monaco from 'monaco-editor';

interface LineExecutionHighlighterProps {
  editor: monaco.editor.IStandaloneCodeEditor | null;
  lineNumber: number | null;
}

export const LineExecutionHighlighter: React.FC<LineExecutionHighlighterProps> = ({ editor, lineNumber }) => {
  const decorationsRef = useRef<string[]>([]);

  useEffect(() => {
    if (!editor) return;

    if (!lineNumber || lineNumber === 0) {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);
      return;
    }

    // Get Monaco runtime from the editor's model to avoid static import of the full monaco-editor bundle
    const monacoModule = (window as any).monaco;
    const RangeClass = monacoModule?.Range;

    if (!RangeClass) {
      // Fallback: use editor API directly without Range constructor
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, [
        {
          range: { startLineNumber: lineNumber, startColumn: 1, endLineNumber: lineNumber, endColumn: 1 },
          options: {
            isWholeLine: true,
            className: 'active-execution-line',
            glyphMarginClassName: 'active-execution-glyph',
          }
        }
      ]);
      return;
    }

    const newDecorations: monaco.editor.IModelDeltaDecoration[] = [
      {
        range: new RangeClass(lineNumber, 1, lineNumber, 1),
        options: {
          isWholeLine: true,
          className: 'active-execution-line',
          glyphMarginClassName: 'active-execution-glyph',
        }
      }
    ];

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, newDecorations);
  }, [editor, lineNumber]);

  return null; // This is a logic-only component
};

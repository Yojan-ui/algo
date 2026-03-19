import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const codeStyle = {
  background: '#000',
  padding: '1rem',
  margin: 0,
  fontSize: '11px',
  lineHeight: '1.7',
  borderRadius: 0,
};

const lineNumStyle = {
  color: '#333',
  fontSize: '10px',
  minWidth: '2.5em',
  paddingRight: '1em',
};

export const CodeBlock = ({ code, language = 'cpp', filename, className = '' }) => (
  <div className={`overflow-hidden ${className}`} data-testid={`code-block-${filename || language}`}>
    {filename && (
      <div className="flex items-center gap-2 px-4 py-2 bg-[#080808] border-b border-[#222] font-mono text-[11px]">
        <span className="text-[#00FF94]">//</span>
        <span className="text-[#888]">{filename}</span>
      </div>
    )}
    <SyntaxHighlighter
      language={language}
      style={vscDarkPlus}
      customStyle={codeStyle}
      showLineNumbers
      lineNumberStyle={lineNumStyle}
      wrapLines
    >
      {code}
    </SyntaxHighlighter>
  </div>
);

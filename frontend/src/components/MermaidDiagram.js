import { useEffect, useRef, useState, useId } from 'react';
import mermaid from 'mermaid';

let initialized = false;
let renderCount = 0;

const initMermaid = () => {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    themeVariables: {
      primaryColor: '#111',
      primaryBorderColor: '#00FF94',
      primaryTextColor: '#E1E1E1',
      lineColor: '#00E5FF',
      secondaryColor: '#111',
      tertiaryColor: '#0a0a0a',
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: '11px',
      nodeBorder: '#00FF94',
      mainBkg: '#111',
      clusterBkg: '#0a0a0a',
      clusterBorder: '#333',
      titleColor: '#E1E1E1',
      edgeLabelBackground: '#0a0a0a',
      nodeTextColor: '#E1E1E1',
    },
    flowchart: {
      htmlLabels: true,
      curve: 'basis',
      padding: 15,
      nodeSpacing: 40,
      rankSpacing: 50,
    },
  });
  initialized = true;
};

export const MermaidDiagram = ({ chart, className = '' }) => {
  const containerRef = useRef(null);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!chart) return;
    initMermaid();

    const id = `mmd-${++renderCount}`;
    setError(null);

    mermaid.render(id, chart)
      .then(({ svg: renderedSvg }) => {
        setSvg(renderedSvg);
      })
      .catch((err) => {
        console.error('Mermaid render error:', err);
        setError('Diagram render failed');
      });
  }, [chart]);

  if (error) {
    return (
      <div className="text-red-400 font-mono text-xs p-4 border border-red-500/20 bg-red-500/5">
        {error}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`mermaid-container ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

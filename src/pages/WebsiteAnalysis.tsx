import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  Globe,
  Loader2,
  ChevronDown,
  ChevronUp,
  Sliders,
  Play
} from 'lucide-react';

export const WebsiteAnalysis: React.FC = () => {
  const { startAnalysis, scanningUrl, pendingUrl, scanStarted, stopWaiting } = useApp();
  const [urlInput, setUrlInput] = useState(pendingUrl);
  const [includeLighthouse, setIncludeLighthouse] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [deviceEmulation, setDeviceEmulation] = useState<'desktop' | 'mobile'>('desktop');
  const [elapsed, setElapsed] = useState(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (urlInput.trim()) {
      startAnalysis(urlInput.trim(), includeLighthouse, deviceEmulation);
    }
  };

  const isScanning = Boolean(scanningUrl);
  useEffect(() => {
    if (!isScanning) return;
    const tick = () => setElapsed(Math.floor((Date.now() - scanStarted) / 1000));
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [isScanning, scanStarted]);

  return (
    <div className="workspace-container fade-in" style={{ maxWidth: '780px' }}>
      {!isScanning ? (
        <div>
          {/* Header */}
          <div style={{ marginBottom: '24px' }}>
            <h1 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--color-fg-default)', letterSpacing: '-0.02em' }}>
              Check a website
            </h1>
            <p style={{ fontSize: '14px', color: 'var(--color-fg-muted)', marginTop: '4px' }}>
              Enter a website address to find speed, accessibility, and SEO improvements.
            </p>
          </div>

          {/* GitHub-style Main Form Box */}
          <div className="gh-box">
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="site-url">
                  Website URL
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Globe
                    size={15}
                    style={{
                      position: 'absolute',
                      left: '12px',
                      color: 'var(--color-fg-muted)',
                      pointerEvents: 'none'
                    }}
                  />
                  <input
                    id="site-url"
                    type="text"
                    placeholder="https://example.com or yourdomain.com"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    className="form-input"
                    style={{
                      paddingLeft: '34px',
                      height: '36px',
                      fontSize: '14px',
                      width: '100%'
                    }}
                    autoFocus
                  />
                </div>
                <span style={{ fontSize: '12px', color: 'var(--color-fg-subtle)' }}>
                  PerfLens connects via headless browser to inspect Core Web Vitals, resources, and accessibility.
                </span>
              </div>

              {/* Scan Options */}
              <div style={{ borderTop: '1px solid var(--color-border-default)', paddingTop: '14px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    fontSize: '13px',
                    color: 'var(--color-fg-default)',
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={includeLighthouse}
                    onChange={(e) => setIncludeLighthouse(e.target.checked)}
                    style={{ accentColor: 'var(--color-accent-fg)', marginTop: '3px' }}
                  />
                  <div>
                    <div style={{ fontWeight: 500 }}>Include Google PageSpeed & Lighthouse telemetry</div>
                    <div style={{ fontSize: '12px', color: 'var(--color-fg-muted)' }}>
                      Gathers field data and standardized performance score comparisons.
                    </div>
                  </div>
                </label>
              </div>

              {/* Advanced Settings Collapsible */}
              <div style={{ borderTop: '1px solid var(--color-border-default)', paddingTop: '12px' }}>
                <button
                  type="button"
                  aria-expanded={showAdvanced}
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  style={{
                    background: 'none',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12.5px',
                    color: 'var(--color-accent-fg)',
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  <Sliders size={13} />
                  <span>Advanced scan settings</span>
                  {showAdvanced ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>

                {showAdvanced && (
                  <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px', backgroundColor: 'var(--color-canvas-subtle)', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)' }}>
                    <div className="form-group">
                      <label className="form-label">Emulated device</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${deviceEmulation === 'desktop' ? 'btn-primary' : 'btn-secondary'}`}
                          aria-pressed={deviceEmulation === 'desktop'}
                          onClick={() => setDeviceEmulation('desktop')}
                        >
                          Desktop (1920x1080)
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${deviceEmulation === 'mobile' ? 'btn-primary' : 'btn-secondary'}`}
                          aria-pressed={deviceEmulation === 'mobile'}
                          onClick={() => setDeviceEmulation('mobile')}
                        >
                          Mobile (Moto G4 4G)
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--color-border-default)', paddingTop: '14px' }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!urlInput.trim()}
                  style={{ minWidth: '140px' }}
                >
                  <Play size={13} fill="currentColor" />
                  <span>Check website</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <section className="gh-box" style={{ padding: 24, overflowWrap: 'anywhere' }}>
          <h2><Loader2 className="spin" size={16} /> Checking {scanningUrl}</h2>
          <progress aria-label="Scan in progress" style={{ width: '100%', margin: '16px 0' }} />
          <p role="timer">{elapsed}s elapsed</p>
          <p style={{ margin: '12px 0' }}>You can browse other pages in this workspace while the scan runs.
            If you stop waiting, the server may still save the report.</p>
          <button type="button" className="btn btn-secondary" onClick={stopWaiting}>Stop waiting</button>
        </section>
      )}
    </div>
  );
};

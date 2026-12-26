import { Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useBackend } from '../../data/backend';
import { SITE } from '../../domain';
import { placeName } from '../../lib/display';
import { cx, Field, Mark } from '../../ui';
import { useSession } from '../session';

const THEMES = [
  { name: 'Gold', paper: '#FFC42E', accent: '#101B2D' },
  { name: 'Blue', paper: '#1F66D6', accent: '#F5BC33' },
  { name: 'Navy and gold', paper: '#0C2340', accent: '#D9A514' },
  { name: 'Green', paper: '#0B4A38', accent: '#F5BC33' },
  { name: 'Ink', paper: '#1B2430', accent: '#DCE4EE' },
];
const FONTS = [
  { name: 'Plain', family: '"Archivo Variable", sans-serif' },
  { name: 'Serif', family: 'Georgia, "Times New Roman", serif' },
  { name: 'Mono', family: 'ui-monospace, Menlo, Consolas, monospace' },
];

/** Dark letters on a light poster, white letters on a dark one, whatever color was picked. */
function lettering(paper: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(paper.slice(at, at + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#101B2D' : '#FFFFFF';
}

/** A poster for the front desk. The QR code is drawn here, so no other service sees it. */
export function Flyer() {
  const { isDemo } = useBackend();
  const { campus, building } = useSession();
  const [headline, setHeadline] = useState('Lost something?');
  const [line, setLine] = useState('Scan to see if it has been turned in.');
  const [colours, setColours] = useState({ paper: THEMES[0].paper, accent: THEMES[0].accent });
  const [font, setFont] = useState(FONTS[0].family);
  const [address, setAddress] = useState(true);
  const [qr, setQr] = useState('');
  const url = isDemo ? `${SITE}/login` : `${window.location.origin}/${campus.slug}`;
  useEffect(() => {
    void QRCode.toDataURL(url, { width: 900, margin: 0, color: { dark: '#101B2D', light: '#FFFFFF' } }).then(setQr);
  }, [url]);

  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
      <div className="space-y-5 print:hidden">
        <Field label="Headline">{(id) => <input id={id} className="input" maxLength={40} value={headline} onChange={(e) => setHeadline(e.target.value)} />}</Field>
        <Field label="Line underneath">{(id) => <textarea id={id} className="input" rows={2} maxLength={120} value={line} onChange={(e) => setLine(e.target.value)} />}</Field>
        <div>
          <p className="mb-1.5 text-sm font-semibold">Colors</p>
          <div className="flex flex-wrap gap-2">
            {THEMES.map((t) => (
              <button key={t.name} aria-label={t.name} title={t.name} aria-pressed={colours.paper === t.paper} onClick={() => setColours({ paper: t.paper, accent: t.accent })}
                className={cx('h-11 w-11 overflow-hidden rounded-lg', colours.paper === t.paper && 'ring-2 ring-brand-600 ring-offset-2')} style={{ background: `linear-gradient(135deg, ${t.paper} 60%, ${t.accent} 60%)` }} />
            ))}
          </div>
          <div className="mt-3 flex gap-5">
            {(['paper', 'accent'] as const).map((part) => (
              <label key={part} className="flex min-h-[44px] items-center gap-2"><input type="color" className="h-8 w-10" value={colours[part]} onChange={(e) => setColours({ ...colours, [part]: e.target.value })} />{part === 'paper' ? 'Background' : 'Accent'}</label>
            ))}
          </div>
        </div>
        <Field label="Lettering">{(id) => <select id={id} className="input" value={font} onChange={(e) => setFont(e.target.value)}>{FONTS.map((f) => <option key={f.name} value={f.family}>{f.name}</option>)}</select>}</Field>
        <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-brand-600" checked={address} onChange={(e) => setAddress(e.target.checked)} /> Show the web address</label>
        <button className="btn-primary w-full" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print or save as PDF</button>
      </div>

      <div className="flyer flex aspect-[8.5/11] w-full max-w-[560px] flex-col items-center rounded-lg px-[8%] pb-[6%] pt-[7%] text-center shadow-lift [container-type:size]" style={{ background: colours.paper, color: lettering(colours.paper) }}>
        <p className="text-[3cqh] font-semibold">{building ? placeName(building.name) : campus.name}</p>
        <p className="mt-[3cqh] text-balance text-[9cqh] font-extrabold leading-none" style={{ fontFamily: font }}>{headline}</p>
        <p className="mt-[2cqh] text-balance text-[3.2cqh] leading-snug">{line}</p>
        <div className="relative my-auto bg-white px-[3.5cqh] pb-[3.5cqh] pt-[8cqh]" style={{ clipPath: 'polygon(5cqh 0, calc(100% - 5cqh) 0, 100% 5cqh, 100% 100%, 0 100%, 0 5cqh)' }}>
          <span className="absolute left-1/2 top-[2.4cqh] h-[3.2cqh] w-[3.2cqh] -translate-x-1/2 rounded-full" style={{ background: colours.paper, boxShadow: `0 0 0 .7cqh ${colours.accent}` }} />
          {qr && <img src={qr} alt={`QR code for ${url}`} className="h-[32cqh] w-[32cqh]" />}
        </div>
        {address && <p className="text-[2.6cqh] font-semibold">{url.replace(/^https?:\/\/(www\.)?/, '')}</p>}
        <p className="mt-[1.6cqh] flex items-center gap-[1cqh] text-[2cqh]"><Mark className="h-[4cqh] w-auto" /> FoundFolio</p>
      </div>
    </div>
  );
}

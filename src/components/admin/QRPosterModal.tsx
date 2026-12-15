import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, Printer, MapPin, QrCode } from 'lucide-react';
import { buildReferralLink, PARTNER_TYPE_MAP } from '@/lib/referral';
import { toast } from 'sonner';
import { StyledQRCode } from '@/components/StyledQRCode';

interface QRPosterModalProps {
  partner: any;
  open: boolean;
  onClose: () => void;
}

const TEMPLATE_SRC = '/assets/qr-standee-template.png';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPinIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.15, size * 0.34, Math.PI, 0, false);
  ctx.lineTo(cx, cy + size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E3FB7E';
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.15, size * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function QRPosterModal({ partner, open, onClose }: QRPosterModalProps) {
  if (!partner) return null;

  const refId = partner.referral_id || partner.qr_tracking_id || '';
  const referralLink =
    partner.referral_link && partner.referral_link.includes('=') && partner.referral_link.split('=')[1]
      ? partner.referral_link
      : buildReferralLink(refId);
  const pType = partner.partner_type || partner.hub_type || '';
  const typeLabel = PARTNER_TYPE_MAP[pType]?.label ?? pType ?? 'Partner Spot';
  const locationText = [partner.city, partner.state].filter(Boolean).join(', ');

  const renderCompositePosterDataUrl = (leftOnly = false): Promise<string> =>
    new Promise((resolve, reject) => {
      const qrCanvas = document.getElementById(`poster-qr-${partner.id}`) as HTMLCanvasElement | null;
      if (!qrCanvas) {
        reject(new Error('QR canvas not ready'));
        return;
      }

      const bgImg = new Image();
      bgImg.crossOrigin = 'anonymous';
      bgImg.onload = () => {
        const fullW = bgImg.naturalWidth || 2000;
        const h = bgImg.naturalHeight || 1414;
        const out = document.createElement('canvas');
        out.width = leftOnly ? Math.round(fullW * 0.489) : fullW;
        out.height = h;
        const ctx = out.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        const w = fullW;
        ctx.drawImage(bgImg, 0, 0, w, h);

        // Card horizontal center in left panel (~24.45% of total width)
        const cardCenterX = Math.round(w * 0.2445);

        // 1. Bright lime-green transparent QR centered inside the sage-green box with equal top/left/right margins
        const qrSize = Math.round(w * 0.256);
        const qrX = Math.round(cardCenterX - qrSize / 2);
        const qrY = Math.round(h * 0.315);
        ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

        // 2. Business Name inside the lime-green strip (bold, large, auto-fit to card width)
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#063B2D';
        ctx.font = `800 ${Math.round(w * 0.029)}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(partner.business_name || '', cardCenterX, Math.round(h * 0.770), Math.round(w * 0.305));

        // 3. Location with Map Pin below Business Name
        if (locationText) {
          ctx.font = `600 ${Math.round(w * 0.0165)}px system-ui, -apple-system, sans-serif`;
          const textW = ctx.measureText(locationText).width;
          const pinSize = Math.round(w * 0.018);
          const gap = Math.round(w * 0.005);
          const totalW = pinSize + gap + textW;
          const startX = cardCenterX - totalW / 2;
          const locY = Math.round(h * 0.822);

          drawPinIcon(ctx, startX + pinSize / 2, locY, pinSize, '#063B2D');
          ctx.textAlign = 'left';
          ctx.fillStyle = '#063B2D';
          ctx.fillText(locationText, startX + pinSize + gap, locY);
        }

        // 4. Partner Code Pill below the card
        if (refId) {
          const codeLabel = `Partner Code: ${refId}`;
          ctx.textAlign = 'center';
          ctx.font = `800 ${Math.round(w * 0.0145)}px system-ui, -apple-system, sans-serif`;
          const textW = ctx.measureText(codeLabel).width;
          const padX = Math.round(w * 0.018);
          const pillW = textW + padX * 2;
          const pillH = Math.round(h * 0.048);
          const pillX = Math.round(cardCenterX - pillW / 2);
          const pillY = Math.round(h * 0.888);

          ctx.fillStyle = '#E0FA76';
          drawRoundedRect(ctx, pillX, pillY, pillW, pillH, Math.round(pillH / 2));
          ctx.fill();

          ctx.fillStyle = '#063B2D';
          ctx.fillText(codeLabel, cardCenterX, Math.round(pillY + pillH / 2));
        }

        resolve(out.toDataURL('image/png'));
      };
      bgImg.onerror = () => reject(new Error('Failed to load standee template'));
      bgImg.src = TEMPLATE_SRC;
    });

  const handlePrint = async () => {
    try {
      const dataUrl = await renderCompositePosterDataUrl();
      const win = window.open('', '_blank', 'width=1050,height=760');
      if (!win) {
        toast.error('Please allow pop-ups to print the poster.');
        return;
      }
      win.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Xplorwing Standee - ${partner.business_name} (${refId})</title>
            <style>
              @page { size: landscape; margin: 0; }
              * { box-sizing: border-box; margin: 0; padding: 0; }
              body { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; }
              img { width: 100%; max-width: 100vw; max-height: 100vh; object-fit: contain; display: block; }
            </style>
          </head>
          <body>
            <img src="${dataUrl}" alt="Xplorwing QR Standee" />
            <script>window.onload = () => { window.print(); };</script>
          </body>
        </html>
      `);
      win.document.close();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to prepare print view');
    }
  };

  const handleDownloadPoster = async (leftOnly = false) => {
    try {
      const dataUrl = await renderCompositePosterDataUrl(leftOnly);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = leftOnly
        ? `Xplorwing-QR-Card-${refId || partner.id}.png`
        : `Xplorwing-Standee-${refId || partner.id}.png`;
      a.click();
      toast.success(leftOnly ? 'Left QR card PNG downloaded!' : 'Complete standee poster PNG downloaded!');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to download poster');
    }
  };

  const handleDownloadQROnly = () => {
    const canvas = document.getElementById(`poster-qr-${partner.id}`) as HTMLCanvasElement | null;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `QR-Only-${refId || partner.id}.png`;
    a.click();
    toast.success('Transparent QR PNG downloaded!');
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-3xl max-h-[92vh] flex flex-col p-4 sm:p-5 overflow-hidden">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="flex items-center gap-2 text-sm sm:text-base font-bold">
            <QrCode className="h-4 w-4 text-[#005445] shrink-0" />
            <span className="truncate">Partner QR Standee — {partner.business_name}</span>
          </DialogTitle>
          <p className="text-xs text-muted-foreground truncate">
            {typeLabel}{locationText ? ` · ${locationText}` : ''} · <span className="font-mono font-semibold text-foreground">{refId}</span>
          </p>
        </DialogHeader>

        {/* Live 2-panel standee preview */}
        <div className="flex-1 overflow-y-auto min-h-0 flex items-center justify-center py-1">
          <div className="relative w-full aspect-[2000/1414] rounded-xl overflow-hidden border shadow-sm bg-[#064A37]">
            <img
              src={TEMPLATE_SRC}
              alt="Xplorwing QR Standee Template"
              className="w-full h-full object-cover select-none pointer-events-none"
            />

            {/* Transparent Lime-Green QR inside sage-green card */}
            <div
              className="absolute flex items-center justify-center"
              style={{
                left: '11.65%',
                top: '31.5%',
                width: '25.6%',
                aspectRatio: '1 / 1',
              }}
            >
              <StyledQRCode
                id={`poster-qr-${partner.id}`}
                value={referralLink}
                size={512}
                gradientFrom="#D7FB64"
                gradientTo="#8CEE4E"
                style={{ width: '100%', height: '100%' }}
              />
            </div>

            {/* Business Name & Location inside the lime-green card strip */}
            <div
              className="absolute flex flex-col items-center justify-center text-center pointer-events-none px-2"
              style={{
                left: '8.2%',
                width: '32.5%',
                top: '73.2%',
                height: '11.8%',
              }}
            >
              <p className="text-[12px] sm:text-lg md:text-[21px] font-extrabold tracking-tight text-[#063B2D] leading-tight truncate w-full">
                {partner.business_name}
              </p>
              {locationText && (
                <p className="text-[9px] sm:text-xs md:text-[13px] font-semibold text-[#063B2D] flex items-center justify-center gap-1 mt-0.5 truncate w-full">
                  <MapPin className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 fill-[#063B2D] text-[#E3FB7E]" />
                  <span className="truncate">{locationText}</span>
                </p>
              )}
            </div>

            {/* Partner Code Pill below card */}
            {refId && (
              <div
                className="absolute flex justify-center pointer-events-none"
                style={{ left: '8.2%', width: '32.5%', top: '88.6%' }}
              >
                <span className="inline-block rounded-full bg-[#E0FA76] px-3.5 py-0.5 text-[9px] sm:text-xs font-extrabold text-[#063B2D] whitespace-nowrap">
                  Partner Code: {refId}
                </span>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="shrink-0 flex-wrap flex-col sm:flex-row gap-2 pt-2 border-t">
          <Button variant="outline" size="sm" onClick={handleDownloadQROnly} className="text-xs">
            <Download className="h-3.5 w-3.5 mr-1.5" /> QR Only (Transparent)
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleDownloadPoster(true)} className="text-xs">
            <Download className="h-3.5 w-3.5 mr-1.5" /> Left QR Card PNG
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleDownloadPoster(false)} className="text-xs">
            <Download className="h-3.5 w-3.5 mr-1.5" /> Full Standee PNG
          </Button>
          <Button size="sm" onClick={handlePrint} className="text-xs bg-[#005445] text-white hover:bg-[#005445]/90">
            <Printer className="h-3.5 w-3.5 mr-1.5" /> Print / Save PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

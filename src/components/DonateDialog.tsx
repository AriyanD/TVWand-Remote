import { useEffect } from 'react';
import { Icon } from './Icon';

interface DonateDialogProps {
  open: boolean;
  onClose: () => void;
}

const donationMethods = [
  {
    title: 'USDT · TRC-20',
    subtitle: 'TRON network',
    image: '/donate/tron-qr.jpg',
    alt: 'TRON donation QR code',
    address: 'TA1Sy5jxd1EM6tMiuAV186ginYpVCdE6TP',
  },
  {
    title: 'BNB · BEP-20',
    subtitle: 'BNB Smart Chain',
    image: '/donate/bnb-qr.jpg',
    alt: 'BNB Smart Chain donation QR code',
    address: '0x8417CBbeafDB90Cd92105DEA44eEEb2434901b39',
  },
];

export function DonateDialog({ open, onClose }: DonateDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-0 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="donate-title"
        className="max-h-[100dvh] w-full max-w-[540px] overflow-y-auto rounded-b-2xl rounded-t-none border border-t-0 border-light-outline-variant bg-light-surface shadow-2xl dark:border-dark-outline-variant dark:bg-dark-surface"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-light-outline-variant bg-light-surface/95 p-4 backdrop-blur dark:border-dark-outline-variant dark:bg-dark-surface/95">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-pink-500/10 text-pink-500">
              <Icon name="favorite" size={20} />
            </span>
            <div>
              <h2 id="donate-title" className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">Support Remote</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Thank you for supporting independent development.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close donation dialog" className="flex h-9 w-9 items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container">
            <Icon name="close" size={21} />
          </button>
        </header>

        <div className="flex flex-col gap-4 p-4">
          <p className="text-center font-body text-body-sm leading-6 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Remote is free and built in spare time. If it helps you control your devices and you would like to support further development:
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {donationMethods.map((method) => (
              <article key={method.title} className="flex min-w-0 flex-col items-center rounded-xl border border-light-outline-variant bg-light-surface-container/70 p-3 text-center dark:border-dark-outline-variant dark:bg-dark-surface-container/70">
                <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{method.title}</h3>
                <p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{method.subtitle}</p>
                <img src={method.image} alt={method.alt} loading="lazy" className="mt-3 aspect-square w-full max-w-[164px] rounded-lg bg-white object-contain p-1" />
                <p dir="ltr" className="mt-3 w-full select-text break-all rounded-lg bg-light-surface-container px-2 py-2 font-mono text-[10px] leading-4 text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">{method.address}</p>
              </article>
            ))}

            <article className="flex min-w-0 flex-col items-center rounded-xl border border-light-outline-variant bg-light-surface-container/70 p-3 text-center dark:border-dark-outline-variant dark:bg-dark-surface-container/70">
              <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Rial · CoffeeBede</h3>
              <p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Donate in rials</p>
              <a href="https://www.coffeebede.com/ariyand" target="_blank" rel="noopener noreferrer" aria-label="Open CoffeeBede donation page" className="mt-3 flex w-full max-w-[164px] flex-col items-center">
                <img src="/donate/coffeebede-qr.png" alt="CoffeeBede donation QR code" loading="lazy" className="aspect-square w-full rounded-lg bg-white object-contain p-1" />
                <span className="mt-2 inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary">
                  <Icon name="coffee" size={16} /> Buy me a coffee
                </span>
              </a>
            </article>
          </div>

          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-center font-body text-body-sm leading-5 text-light-on-surface dark:text-dark-on-surface">
            ⚠️ Always choose the matching network in your wallet; a transfer on the wrong network can be lost.
          </p>
          <p className="text-center font-body text-body-sm leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Support is entirely optional. Starring the repository, reporting bugs and sharing the app with a friend help just as much. 💜
          </p>
        </div>
      </section>
    </div>
  );
}

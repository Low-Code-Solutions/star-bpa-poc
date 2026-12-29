import logoUrl from '@/assets/logo.svg';

/** The STAR logo. The size comes from the class (see .logo in global.css), so each place can scale it. */
export function Logo({ className = '' }: { className?: string }) {
  return <img src={logoUrl} alt="STAR" className={`logo ${className}`.trim()} />;
}

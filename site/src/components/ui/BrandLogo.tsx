type BrandLogoProps = {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
};

/**
 * The one and only way the SHX mark is rendered on the site: the same glass
 * tile and the same inset everywhere, only the size changes.
 */
export const BrandLogo = ({ size = 'md', className = '' }: BrandLogoProps) => (
  <span className={`brand-logo brand-logo-${size} ${className}`.trim()} aria-hidden="true">
    <img src="/brand/Logo-256.webp" alt="" width="515" height="478" decoding="async" draggable={false} />
  </span>
);

import { Button as TronButton } from '@nyc-tron/ui/components/Button';
import { forgeRadius } from './theme';
import type { StudioButtonProps } from './ui';

/** Forge's `outline` is NYC-Tron's bordered `secondary`. `tone` is ignored:
 * colour comes from the theme tokens. */
export function Button({ variant, tone: _tone, cornerRadius, selected, targetSize, ...props }: StudioButtonProps) {
  return <TronButton {...props} {...(targetSize === undefined ? {} : {targetSize})} {...(variant === undefined ? {} : { variant: variant === 'outline' ? 'secondary' as const : variant })}
    {...(selected === undefined ? {} : { accessibilityState: { selected } })}
    style={{ ...(cornerRadius === undefined ? {} : { borderRadius: cornerRadius === forgeRadius.md ? forgeRadius.md : forgeRadius.sm }), ...(targetSize === undefined ? {} : { minHeight: targetSize, minWidth: targetSize }) }} />;
}

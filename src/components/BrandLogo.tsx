interface BrandLogoProps {
  size?: number
  className?: string
}

export const MYALTER_LOGO_PATH =
  'M619 261 C683 255 744 282 778 334 L880 505 C849 502 818 501 787 501 C749 463 708 430 660 431 C603 431 565 471 521 538 C487 587 452 641 437 674 C422 707 431 738 461 746 C488 753 510 730 541 699 C614 620 680 555 772 540 C907 517 1018 610 1038 736 C1058 857 996 948 917 957 C836 972 777 923 749 846 C731 794 724 746 708 715 C692 683 665 678 644 707 C616 746 595 802 570 839 C527 906 484 946 414 958 C309 978 222 901 214 803 C208 753 220 714 239 683 L459 372 C509 301 555 266 619 261 Z'

export function BrandLogo({ size = 22, className }: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 -16 1254 1254"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d={MYALTER_LOGO_PATH} />
    </svg>
  )
}

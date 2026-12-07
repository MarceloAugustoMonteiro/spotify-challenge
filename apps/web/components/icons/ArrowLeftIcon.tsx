interface ArrowLeftIconProps {
  color?: string
}

export const ArrowLeftIcon = ({ color = '#ffffff' }: ArrowLeftIconProps) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M19 12H5m7-7-7 7 7 7" />
  </svg>
)

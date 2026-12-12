import { getInitials } from '../../utils/formatters';

export function Avatar({ name, color = '#4f46e5', size = 28 }) {
  return (
    <span
      className="avatar"
      style={{ backgroundColor: color, width: size, height: size }}
      title={name}
      aria-label={name}
    >
      {getInitials(name)}
    </span>
  );
}

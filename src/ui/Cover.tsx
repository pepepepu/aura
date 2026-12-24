import { coverAt } from "../services/music";

interface CoverProps {
  cover: string;
  size: number;
  className?: string;
  part?: string;
}

export function Cover({ cover, size, className, part }: CoverProps) {
  return (
    <span className={className ? `cover ${className}` : "cover"} data-part={part}>
      {cover && <img src={coverAt(cover, size)} alt="" draggable={false} />}
    </span>
  );
}

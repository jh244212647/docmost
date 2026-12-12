import { Skeleton } from "@mantine/core";
import classes from "@/features/bases/styles/base.module.css";

const WIDTHS = [40, 70, 55, 80, 60];

type BaseTableSkeletonProps = {
  rows?: number;
  columns?: number;
};

export function BaseTableSkeleton({
  rows = 6,
  columns = 5,
}: BaseTableSkeletonProps = {}) {
  return (
    <div className={classes.skeleton}>
      <div className={classes.skeletonGrid}>
        {Array.from({ length: rows + 1 }).map((_, rowIndex) => (
          <div className={classes.skeletonRow} key={rowIndex}>
            {Array.from({ length: columns }).map((__, columnIndex) => (
              <Skeleton
                key={columnIndex}
                height={rowIndex === 0 ? 14 : 10}
                width={`${WIDTHS[(rowIndex + columnIndex) % WIDTHS.length]}%`}
                radius="sm"
                style={{ flex: 1 }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

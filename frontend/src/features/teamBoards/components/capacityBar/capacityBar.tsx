import styles from "./capacityBar.module.css";

type CapacityBarProps = {
    first: number;
    second: number;
    width?: string;
    height?: string;
};

export default function CapacityBar({ first, second, width, height}: CapacityBarProps) {
    const ratio = first > 0 ? first / second : 0;
    const percent = Math.min(100, Math.max(0, ratio * 100));
    const isOver = first > second;

    return (
        <div className={styles.capacity} style={{ width, height }}>
            <div
                className={styles.capacityTrack}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={first}
                aria-valuenow={Math.min(first, second)}
            >
                <div
                    className={`${styles.capacityFill} ${isOver ? styles.capacityOver : ""}`}
                    style={{ width: `${percent}%` }}
                />
            </div>
        </div>
    );
}
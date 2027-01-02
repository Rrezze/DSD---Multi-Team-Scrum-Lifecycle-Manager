import type { TextareaHTMLAttributes } from "react";

import styles from "./autoGrowTextarea.module.css";

interface AutoGrowTextareaProps
    extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "className"> {
    value: string;
    onChange: (value: string) => void;
    // Class of the container, which can set --textarea-padding and --textarea-border
    className?: string;
}

/** A textarea always as tall as its text, and at least `rows`. The CSS does it. */
export default function AutoGrowTextarea({
    value,
    onChange,
    className = "",
    hidden,
    ...textareaProps
}: AutoGrowTextareaProps) {
    return (
        <div className={`${styles.grow} ${className}`} data-text={value} hidden={hidden}>
            <textarea
                {...textareaProps}
                className={styles.input}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
        </div>
    );
}

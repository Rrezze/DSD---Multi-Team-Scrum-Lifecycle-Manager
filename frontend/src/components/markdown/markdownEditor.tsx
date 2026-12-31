import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import AutoGrowTextarea from "../autoGrowTextarea/autoGrowTextarea";
import Button from "../button/Button";
import { EditIcon, EyeIcon } from "../icons/Icons";
import MarkdownText from "./markdownText";
import styles from "./markdownEditor.module.css";

interface MarkdownEditorProps
    extends Omit<ComponentProps<typeof AutoGrowTextarea>, "className" | "hidden"> {
    // Shown next to the button, when the container doesn't have its own
    label?: ReactNode;
    // Inside an accordion: no border, and the button is on the row of its title.
    // The accordion needs position: relative.
    inAccordion?: boolean;
}

/** A textarea for Markdown, with a button to see how the text will look. */
export default function MarkdownEditor({
    label,
    inAccordion = false,
    value,
    onChange,
    ...textareaProps
}: MarkdownEditorProps) {
    const [isPreview, setIsPreview] = useState(false);

    return (
        <>
            <div className={`${styles.toolbar} ${inAccordion ? styles.inAccordion : ""}`}>
                {label}
                <Button
                    type="button"
                    variant="secondary"
                    className={styles.toggle}
                    onClick={() => setIsPreview(!isPreview)}
                >
                    {isPreview ? <EditIcon size={14} /> : <EyeIcon size={14} />}
                    {isPreview ? "Write" : "Preview"}
                </Button>
            </div>
            {/* Only hidden in the preview, so Ctrl+Z still works after Write */}
            <AutoGrowTextarea
                {...textareaProps}
                className={inAccordion ? `${styles.input} ${styles.inAccordion}` : ""}
                hidden={isPreview}
                value={value}
                onChange={onChange}
            />
            {isPreview && (
                <div
                    className={`${styles.preview} ${inAccordion ? styles.inAccordion : ""}`}
                    role="region"
                    aria-label="Description preview"
                >
                    {value.trim()
                        ? <MarkdownText text={value} />
                        : <p className={styles.empty}>Nothing to preview.</p>}
                </div>
            )}
        </>
    );
}

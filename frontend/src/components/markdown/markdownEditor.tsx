import { useState } from "react";
import type { ReactNode, TextareaHTMLAttributes } from "react";

import Button from "../button/Button";
import { EditIcon, EyeIcon } from "../icons/Icons";
import MarkdownText from "./markdownText";
import styles from "./markdownEditor.module.css";

interface MarkdownEditorProps
    extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "className"> {
    // Shown next to the button, when the container doesn't have its own
    label?: ReactNode;
    // Inside an accordion: no border, and the button is on the row of its title.
    // The accordion needs position: relative.
    inAccordion?: boolean;
    value: string;
    onChange: (value: string) => void;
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
            {/* Always as tall as its text, see the CSS.
                Only hidden in the preview, so Ctrl+Z still works after Write */}
            <div
                className={`${styles.grow} ${inAccordion ? styles.inAccordion : ""}`}
                data-text={value}
                hidden={isPreview}
            >
                <textarea
                    {...textareaProps}
                    className={styles.input}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                />
            </div>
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

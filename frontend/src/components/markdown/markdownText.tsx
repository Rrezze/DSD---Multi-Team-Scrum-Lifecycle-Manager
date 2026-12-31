import Markdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkBreaks from "remark-breaks";

import styles from "./markdownText.module.css";

const components: Components = {
    // The page already has its h1 and h2
    h1: "h3",
    h2: "h4",
    h3: "h5",
    h4: "h6",
    h5: "h6",
    a: ({ href, title, children }) => (
        <a href={href} title={title} target="_blank" rel="noopener noreferrer">
            {children}
        </a>
    ),
    // Never loaded, they would come from other websites: only their text is shown
    img: ({ alt }) => <>{alt}</>,
};

// Without it, a single new line would be ignored
const plugins = [remarkBreaks];

/**
 * Text written in Markdown, formatted: bold, titles, lists, links.
 * HTML is shown as it was typed, never executed.
 */
export default function MarkdownText({ text }: { text: string }) {
    return (
        <div className={styles.markdown}>
            <Markdown remarkPlugins={plugins} components={components}>
                {text}
            </Markdown>
        </div>
    );
}

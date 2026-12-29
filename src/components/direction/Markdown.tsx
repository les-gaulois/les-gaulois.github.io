import { useMemo } from "preact/hooks";
import { formatDiscordTime, parseBlocks, parseInline, type Block, type Inline, type ReadOptions } from "../../lib/compte/discord-markdown";
import { cleanText } from "../../lib/compte/discord-message";

/** La mise en forme de Discord, lue pour l'aperçu des messages. */

function Inlines({ nodes, now }: { nodes: Inline[]; now: number }) {
  return (
    <>
      {nodes.map((node, i) => {
        switch (node.t) {
          case "text":
            return node.v;
          case "br":
            return <br key={i} />;
          case "b":
            return (
              <strong key={i}>
                <Inlines nodes={node.c} now={now} />
              </strong>
            );
          case "i":
            return (
              <em key={i}>
                <Inlines nodes={node.c} now={now} />
              </em>
            );
          case "u":
            return (
              <u key={i}>
                <Inlines nodes={node.c} now={now} />
              </u>
            );
          case "s":
            return (
              <s key={i}>
                <Inlines nodes={node.c} now={now} />
              </s>
            );
          case "spoiler":
            return (
              <span key={i} class="md-spoiler" title="Caché sur Discord jusqu'au clic">
                <Inlines nodes={node.c} now={now} />
              </span>
            );
          case "code":
            return (
              <code key={i} class="md-code">
                {node.v}
              </code>
            );
          case "link":
            // Le lien de l'aperçu s'ouvre à part, comme sur Discord : on ne quitte pas le formulaire.
            return (
              <a key={i} href={node.href} target="_blank" rel="noopener noreferrer">
                <Inlines nodes={node.c} now={now} />
              </a>
            );
          case "mention":
            return (
              <span key={i} class="md-mention" title={`Identifiant ${node.id}`}>
                {node.kind === "role" ? "@rôle" : node.kind === "user" ? "@membre" : "#salon"}
              </span>
            );
          case "everyone":
            return (
              <span key={i} class="md-mention">
                @everyone
              </span>
            );
          case "here":
            return (
              <span key={i} class="md-mention">
                @here
              </span>
            );
          case "time":
            return (
              <span key={i} class="md-time">
                {formatDiscordTime(node.unix, node.style, now)}
              </span>
            );
          case "emoji":
            return `:${node.name}:`;
        }
      })}
    </>
  );
}

function Blocks({ blocks, now }: { blocks: Block[]; now: number }) {
  return (
    <>
      {blocks.map((block, i) => {
        switch (block.t) {
          case "p":
            return (
              <p key={i} class="md-p">
                <Inlines nodes={block.c} now={now} />
              </p>
            );
          case "h":
            // Pas de vrai titre de page : ce n'en est pas un ici, et les titres du site sont en capitales.
            return (
              <p key={i} class={`md-h md-h${block.level}`}>
                <Inlines nodes={block.c} now={now} />
              </p>
            );
          case "sub":
            return (
              <p key={i} class="md-sub">
                <Inlines nodes={block.c} now={now} />
              </p>
            );
          case "quote":
            return (
              <blockquote key={i} class="md-quote">
                <Blocks blocks={block.c} now={now} />
              </blockquote>
            );
          case "pre":
            return (
              <pre key={i} class="md-pre">
                <code>{block.v}</code>
              </pre>
            );
          case "list": {
            const items = block.items.map((item, j) => (
              <li key={j} style={item.depth > 0 ? { marginLeft: `${item.depth * 1.25}rem` } : undefined}>
                <Inlines nodes={item.c} now={now} />
              </li>
            ));
            return block.ordered ? (
              <ol key={i} class="md-list md-list-ol" start={block.start}>
                {items}
              </ol>
            ) : (
              <ul key={i} class="md-list">
                {items}
              </ul>
            );
          }
        }
      })}
    </>
  );
}

/** Un texte lu comme Discord le lit à cet endroit du message. */
export function Markdown({ text, read, now, inline = false }: { text: string; read: ReadOptions; now: number; inline?: boolean }) {
  const clean = cleanText(text);
  const blocks = useMemo(() => (inline ? null : parseBlocks(clean, read)), [clean, read, inline]);
  const nodes = useMemo(() => (inline ? parseInline(clean, read) : null), [clean, read, inline]);
  if (clean === "") return null;
  return nodes ? <Inlines nodes={nodes} now={now} /> : <Blocks blocks={blocks ?? []} now={now} />;
}

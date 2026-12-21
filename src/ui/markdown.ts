import { Marked } from 'marked';

import type { Post } from '../model/post.js';
import { Html } from './html.js';

// A post's body as HTML. Posts come from the host's own repo, so HTML inside them is drawn as written.
// Each ## heading gets the anchor Post.headings() gives it (skin B's "On this page").
export function bodyHtml(post: Post): Html {
  const ids = post.headings().map((h) => h.id);
  let next = 0;
  const marked = new Marked({ gfm: true, async: false });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        return depth === 2 ? `<h2 id="${ids[next++]}">${inner}</h2>\n` : `<h${depth}>${inner}</h${depth}>\n`;
      },
    },
  });
  return new Html(marked.parse(post.body) as string);
}

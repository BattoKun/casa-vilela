/* Renderizador Markdown mínimo (GFM: títulos, listas, tablas, citas, código). */
(function (global) {
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeUrl(url) {
    const u = String(url || "").trim();
    if (/^(https?:|mailto:|#|\/|\.\/|\.\.\/)/i.test(u)) return u;
    if (/^[a-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+$/i.test(u) && !/^[a-z]+:/i.test(u)) return u;
    return "#";
  }

  function inline(text) {
    const slots = [];
    let s = String(text);
    s = s.replace(/`([^`]+)`/g, function (_, code) {
      slots.push("<code>" + escapeHtml(code) + "</code>");
      return "\u0000" + (slots.length - 1) + "\u0000";
    });
    s = escapeHtml(s);
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function (_, label, href) {
      return '<a href="' + escapeHtml(safeUrl(href)) + '" rel="noopener noreferrer">' + label + "</a>";
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
    s = s.replace(/(^|[^_])_([^_\n]+)_(?!_)/g, "$1<em>$2</em>");
    s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) {
      return slots[Number(i)];
    });
    return s;
  }

  function isTableSep(line) {
    return /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line);
  }

  function splitRow(line) {
    let s = line.trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|")) s = s.slice(0, -1);
    return s.split("|").map(function (c) { return c.trim(); });
  }

  function alignOf(cell) {
    const c = cell.trim();
    const left = c.startsWith(":");
    const right = c.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return "";
  }

  function renderMarkdown(src) {
    const lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let i = 0;
    let para = [];

    function flushPara() {
      if (!para.length) return;
      out.push("<p>" + inline(para.join(" ")) + "</p>");
      para = [];
    }

    while (i < lines.length) {
      const line = lines[i];

      if (/^```/.test(line)) {
        flushPara();
        const buf = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i])) {
          buf.push(lines[i]);
          i += 1;
        }
        i += 1;
        out.push("<pre><code>" + escapeHtml(buf.join("\n")) + "</code></pre>");
        continue;
      }

      if (/^\s*$/.test(line)) {
        flushPara();
        i += 1;
        continue;
      }

      if (/^\s*---+\s*$/.test(line) || /^\s*\*\*\*+\s*$/.test(line)) {
        flushPara();
        out.push("<hr>");
        i += 1;
        continue;
      }

      const heading = /^(#{1,6})\s+(.*)$/.exec(line);
      if (heading) {
        flushPara();
        const n = heading[1].length;
        out.push("<h" + n + ">" + inline(heading[2].replace(/\s+#+\s*$/, "")) + "</h" + n + ">");
        i += 1;
        continue;
      }

      if (/^\s*>/.test(line)) {
        flushPara();
        const buf = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          buf.push(lines[i].replace(/^\s*>\s?/, ""));
          i += 1;
        }
        out.push("<blockquote>" + renderMarkdown(buf.join("\n")) + "</blockquote>");
        continue;
      }

      if (i + 1 < lines.length && line.indexOf("|") !== -1 && isTableSep(lines[i + 1])) {
        flushPara();
        const headers = splitRow(line);
        const aligns = splitRow(lines[i + 1]).map(alignOf);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].indexOf("|") !== -1 && !/^\s*$/.test(lines[i])) {
          rows.push(splitRow(lines[i]));
          i += 1;
        }
        let html = '<div class="table-wrap"><table><thead><tr>';
        headers.forEach(function (h, idx) {
          const a = aligns[idx] ? ' style="text-align:' + aligns[idx] + '"' : "";
          html += "<th" + a + ">" + inline(h) + "</th>";
        });
        html += "</tr></thead><tbody>";
        rows.forEach(function (row) {
          html += "<tr>";
          headers.forEach(function (_, idx) {
            const a = aligns[idx] ? ' style="text-align:' + aligns[idx] + '"' : "";
            html += "<td" + a + ">" + inline(row[idx] || "") + "</td>";
          });
          html += "</tr>";
        });
        html += "</tbody></table></div>";
        out.push(html);
        continue;
      }

      const ul = /^\s*[-*+]\s+(.*)$/.exec(line);
      const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (ul || ol) {
        flushPara();
        const ordered = Boolean(ol);
        const tag = ordered ? "ol" : "ul";
        const items = [];
        while (i < lines.length) {
          const m = ordered
            ? /^\s*\d+[.)]\s+(.*)$/.exec(lines[i])
            : /^\s*[-*+]\s+(.*)$/.exec(lines[i]);
          if (!m) break;
          items.push("<li>" + inline(m[1]) + "</li>");
          i += 1;
        }
        out.push("<" + tag + ">" + items.join("") + "</" + tag + ">");
        continue;
      }

      para.push(line.trim());
      i += 1;
    }
    flushPara();
    return out.join("\n");
  }

  global.VilelaMarkdown = { render: renderMarkdown, escapeHtml: escapeHtml };
})(window);

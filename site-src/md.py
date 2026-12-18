import re, html

def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'`([^`]+)`', r'<code>\1</code>', t)
    t = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', t)
    t = re.sub(r'\[([^\]]+)\]\(((?:https?://|/)[^)]+)\)', r'<a href="\2">\1</a>', t)
    return t

def conv(md):
    lines = md.strip('\n').split('\n'); out = []; i = 0
    while i < len(lines):
        L = lines[i]
        if L.startswith('```'):
            j = i + 1; buf = []
            while not lines[j].startswith('```'): buf.append(lines[j]); j += 1
            out.append('<pre><code>' + html.escape('\n'.join(buf), quote=False) + '</code></pre>'); i = j + 1; continue
        if L.startswith('### '):
            t = L[4:]; slug = re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')
            out.append(f'<h3 id="{slug}">' + inline(t) + '</h3>'); i += 1; continue
        if L.startswith('## '):
            t = L[3:]; slug = re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')
            out.append(f'<h2 id="{slug}">' + inline(t) + '</h2>'); i += 1; continue
        if L.startswith('> '):
            buf = []
            while i < len(lines) and lines[i].startswith('>'): buf.append(lines[i][2:] if lines[i].startswith('> ') else ''); i += 1
            out.append('<blockquote>' + ''.join('<p>' + inline(x) + '</p>' for x in '\n'.join(buf).split('\n\n') if x.strip()) + '</blockquote>'); continue
        if L.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                rows.append([c.strip() for c in lines[i].strip('|').split('|')]); i += 1
            head, body = rows[0], rows[2:]
            t = '<div class="table-wrap"><table><thead><tr>' + ''.join('<th>' + inline(c) + '</th>' for c in head) + '</tr></thead><tbody>'
            t += ''.join('<tr>' + ''.join('<td>' + inline(c) + '</td>' for c in r) + '</tr>' for r in body) + '</tbody></table></div>'
            out.append(t); continue
        if re.match(r'- \[ \] ', L):
            items = []
            while i < len(lines) and lines[i].startswith('- [ ] '): items.append(lines[i][6:]); i += 1
            out.append('<ul class="checklist">' + ''.join('<li>' + inline(x) + '</li>' for x in items) + '</ul>'); continue
        if L.startswith('- '):
            items = []
            while i < len(lines) and lines[i].startswith('- '): items.append(lines[i][2:]); i += 1
            out.append('<ul>' + ''.join('<li>' + inline(x) + '</li>' for x in items) + '</ul>'); continue
        m = re.match(r'(\d+)\. ', L)
        if m:
            items = []; start = int(m.group(1))
            while i < len(lines) and re.match(r'\d+\. ', lines[i]): items.append(re.sub(r'^\d+\. ', '', lines[i])); i += 1
            out.append('<ol start="%d">' % start + ''.join('<li>' + inline(x) + '</li>' for x in items) + '</ol>'); continue
        if L.strip() == '': i += 1; continue
        if L.startswith('[[NOTE]]'):
            out.append('<p class="note">' + inline(L[8:].strip()) + '</p>'); i += 1; continue
        out.append('<p>' + inline(L) + '</p>'); i += 1
    return '\n'.join(out)

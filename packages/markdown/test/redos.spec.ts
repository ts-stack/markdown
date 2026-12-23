import { BlockLexer, ExtendRegexp, InlineLexer, Marked } from '@ts-stack/markdown';

class ExposedBlockLexer extends BlockLexer<typeof BlockLexer> {
  static getBaseRules() {
    return this.getRulesBase();
  }

  static getGfmRules() {
    return this.getRulesGfm();
  }

  callExecFences(src: string): RegExpExecArray | null {
    return this.execFences(src);
  }
}

class ExposedInlineLexer extends InlineLexer {
  static getBaseRules() {
    return this.getRulesBase();
  }

  callExecCode(src: string): RegExpExecArray | null {
    return this.execCode(src);
  }
}

function createPrng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomString(rand: () => number, alphabet: string[], maxLen: number): string {
  const len = Math.floor(rand() * (maxLen + 1));
  let out = '';
  for (let i = 0; i < len; i++) {
    out += alphabet[Math.floor(rand() * alphabet.length)];
  }
  return out;
}

describe('ReDoS fixes', () => {
  const oldHeadingBase = /^ *(#{1,6}) *([^\n]+?) *#* *(?:\n+|$)/;
  const oldHeadingGfm = /^ *(#{1,6}) +([^\n]+?) *#* *(?:\n+|$)/;
  const oldFences = /^ *(`{3,}|~{3,})[ \.]*((\S+)? *[^\n]*)\n([\s\S]*?)\s*\1 *(?:\n+|$)/;
  const oldCode = /^(`+)([\s\S]*?[^`])\1(?!`)/;
  const oldHref = /\s*<?([\s\S]*?)>?(?:\s+['"]([\s\S]*?)['"])?\s*/;
  const inside = /(?:\[[^\]]*\]|[^\[\]]|\](?=[^\[]*\]))*/;
  const oldLink = new ExtendRegexp(/^!?\[(inside)\]\(href\)/)
    .setGroup('inside', inside)
    .setGroup('href', oldHref)
    .getRegexp();

  const blockBase = ExposedBlockLexer.getBaseRules();
  const blockGfm = ExposedBlockLexer.getGfmRules();
  const inlineBase = ExposedInlineLexer.getBaseRules();
  const blockLexer = new ExposedBlockLexer(BlockLexer, { ...Marked.options });
  const inlineLexer = new ExposedInlineLexer(ExposedInlineLexer, {}, { ...Marked.options });

  describe('equivalence with original expressions', () => {
    it('matches headings identically on edge cases and random inputs', () => {
      const cases = [
        '# a',
        '# a   ',
        '# a ###',
        '# a   ###   ',
        '# a # ### ',
        '# a ##  ###  ',
        '# a   ###   b',
        '#   ',
        '###',
        '#######',
        '########',
        '#########',
        '######## ',
        '###### #########',
        '# ########',
        '# #########',
        '# a######## ',
        '# a######## #',
        '# a######## # #',
        '######' + '#'.repeat(12) + 'x',
        '# a\n\nnext',
        '  ##   title  ##  \nbody',
      ];

      for (const sample of cases) {
        expect(blockBase.heading.exec(sample)).toEqual(oldHeadingBase.exec(sample));
        expect(blockGfm.heading.exec(sample)).toEqual(oldHeadingGfm.exec(sample));
      }

      const rand = createPrng(1);
      const alphabet = ['#', ' ', 'a', 'b', '\n', '\t'];
      for (let i = 0; i < 1000; i++) {
        const sample = randomString(rand, alphabet, 16);
        expect(blockBase.heading.exec(sample)).toEqual(oldHeadingBase.exec(sample));
        expect(blockGfm.heading.exec(sample)).toEqual(oldHeadingGfm.exec(sample));
      }
    });

    it('matches links identically on edge cases and random inputs', () => {
      const cases = [
        '[a](https://example.com)',
        '[a](https://example.com "title")',
        "[a](   'title' )",
        "[a](  'title')",
        '[a](   )',
        '[a](   >)',
        '[a](  <  >  \'t\'  )',
        '[a](  <  \'t\')',
        '[a]( <  )',
        '[a](a   )',
        "[a](a   't')",
        "[a](a  't'  )",
        "[a](a   >  't')",
        "[a](a > 't')",
        "[a](a  't'x)",
        "[a](a   't'x)",
        "[a](  <x 't')",
        "[a](  <x   't' >)",
        "[a](a 't' 'u')",
        "[a](a 't\")",
        '[a](a\n b)',
        '[a](a\t\t"b")',
      ];

      for (const sample of cases) {
        expect(inlineBase.link.exec(sample)).toEqual(oldLink.exec(sample));
      }

      const rand = createPrng(2);
      const alphabet = [' ', '\t', '\n', '<', '>', "'", '"', 'a', ')'];
      for (let i = 0; i < 1000; i++) {
        const sample = '[a](' + randomString(rand, alphabet, 12);
        expect(inlineBase.link.exec(sample)).toEqual(oldLink.exec(sample));
      }
    });

    it('matches fences identically (regex, execFences, and paragraph lookahead)', () => {
      const cases = [
        '```\ncode\n```',
        '```\ncode\n```\n',
        '```\ncode\n```   \n\nnext',
        '```js foo  \ncode\n```',
        '```.js foo\ncode\n```',
        '```  . js\ncode\n```',
        '```   \ncode\n```',
        '```.\nfoo\n```',
        '```\n\n```',
        '```\n   a   \n  ```\n',
        '```\nhello```',
        '```\n````\n```',
        '````\nfoo\n```\n',
        '````.js\nfoo\n```\n',
        '`````js\n```\nfoo\n````\nbar\n````\n',
        '``````\n```\n````\n`````\n``````\n',
        '~~~bash\necho hi\n~~~\n',
        '~~~~\n~~~\n',
        '```\nfoo\n~~~\n',
        '```\nfoo\n```b\n```',
        '   ```js\ncode\n```',
        '```',
        '```\ncode',
      ];

      for (const sample of cases) {
        const expected = oldFences.exec(sample);
        const expectedNormalized = expected
          ? [expected[0], expected[1], expected[2], expected[3], expected[4]]
          : null;

        const actualRegex = blockGfm.fences.exec(sample);
        const actualRegexNormalized = actualRegex
          ? [
              actualRegex[0],
              actualRegex[1],
              actualRegex[2],
              actualRegex[3],
              actualRegex[4].slice(0, -actualRegex[1].length).trimEnd(),
            ]
          : null;

        const actualExec = blockLexer.callExecFences(sample);

        expect(actualRegexNormalized).toEqual(expectedNormalized);
        expect(actualExec).toEqual(expectedNormalized);

        // Paragraph break behavior after a preceding line.
        const withPrefix = 'a\n' + sample;
        const oldParagraph = new ExtendRegexp(blockBase.paragraph)
          .setGroup('(?!', `(?!${oldFences.source.replace('\\1', '\\2')}|${blockBase.list.source.replace('\\1', '\\3')}|`)
          .getRegexp();
        expect(blockGfm.paragraph.exec(withPrefix)).toEqual(oldParagraph.exec(withPrefix));
      }

      const rand = createPrng(3);
      const alphabet = ['`', '~', ' ', '.', 'a', '\n'];
      const oldParagraph = new ExtendRegexp(blockBase.paragraph)
        .setGroup('(?!', `(?!${oldFences.source.replace('\\1', '\\2')}|${blockBase.list.source.replace('\\1', '\\3')}|`)
        .getRegexp();
      for (let i = 0; i < 1000; i++) {
        const sample = randomString(rand, alphabet, 16);
        const expected = oldFences.exec(sample);
        const expectedNormalized = expected
          ? [expected[0], expected[1], expected[2], expected[3], expected[4]]
          : null;

        const actualRegex = blockGfm.fences.exec(sample);
        const actualRegexNormalized = actualRegex
          ? [
              actualRegex[0],
              actualRegex[1],
              actualRegex[2],
              actualRegex[3],
              actualRegex[4].slice(0, -actualRegex[1].length).trimEnd(),
            ]
          : null;

        expect(actualRegexNormalized).toEqual(expectedNormalized);
        expect(blockLexer.callExecFences(sample)).toEqual(expectedNormalized);

        const withPrefix = 'p\n' + sample;
        expect(blockGfm.paragraph.exec(withPrefix)).toEqual(oldParagraph.exec(withPrefix));
      }
    });

    it('matches code spans identically on edge cases and random inputs', () => {
      const cases = [
        '`a`',
        '``a``',
        '```foo``bar```',
        '```foo``bar',
        '````',
        '``x`',
        '``x```',
        '```x```y```',
        '```x``y``z',
        '```x``y`',
        '```x`y``z',
        '`a\nb`',
        'no backticks',
        '`` `a` ``',
      ];

      for (const sample of cases) {
        const expected = oldCode.exec(sample);
        const expectedNormalized = expected ? [expected[0], expected[1], expected[2]] : null;
        expect(inlineLexer.callExecCode(sample)).toEqual(expectedNormalized);
      }

      const rand = createPrng(4);
      const alphabet = ['`', 'a', ' ', '\n'];
      for (let i = 0; i < 1000; i++) {
        const sample = randomString(rand, alphabet, 14);
        const expected = oldCode.exec(sample);
        const expectedNormalized = expected ? [expected[0], expected[1], expected[2]] : null;
        expect(inlineLexer.callExecCode(sample)).toEqual(expectedNormalized);
      }
    });
  });

  describe('performance on reported PoC inputs', () => {
    const pocCases: Array<[string, string]> = [
      ['link 4000', '[a](' + ' '.repeat(4000)],
      ['link tabs 1000', '[a](' + '\t'.repeat(1000)],
      ['heading 4000', '# a' + ' '.repeat(4000) + 'b'],
      ['heading tabs 1000', '# a' + '\t'.repeat(1000) + 'b'],
      ['fence 4000', ' ' + '`'.repeat(4000) + '\0'],
      ['paragraph fence 4000', 'a|b\n' + '`'.repeat(4000) + 'x|'],
      ['code 4000', 'a ' + '`'.repeat(4000) + 'x'],
    ];

    it.each(pocCases)('parses %s in under 200ms', (_label, input) => {
      const start = Date.now();
      Marked.parse(input);
      expect(Date.now() - start).toBeLessThan(200);
    });

    const largeLinearCases: Array<[string, string]> = [
      ['fence 20000', ' ' + '`'.repeat(20000) + '\0'],
      ['fence newline unclosed 20000', ' ' + '`'.repeat(20000) + '\n' + '`'.repeat(20000) + 'x'],
      ['fence tildes 20000', ' ' + '~'.repeat(20000) + '\0'],
      ['paragraph fence 20000', 'a|b\n' + '`'.repeat(20000) + 'x|'],
      ['paragraph fence newline 20000', 'a|b\n' + '`'.repeat(20000) + '\n' + '`'.repeat(20000) + 'x|'],
      ['code 20000', 'a ' + '`'.repeat(20000) + 'x'],
      ['heading hashes 20000', '# a' + '#'.repeat(20000) + 'b'],
      ['heading base 20000', '######' + '#'.repeat(20000) + 'b'],
    ];

    it.each(largeLinearCases)('parses %s in under 200ms', (_label, input) => {
      const start = Date.now();
      Marked.parse(input);
      expect(Date.now() - start).toBeLessThan(200);
    });

    const directRuleChecks: Array<[string, () => unknown, number]> = [
      ['inlineBase.link (20000 spaces)', () => inlineBase.link.exec('[a](' + ' '.repeat(20000)), 100],
      ['inlineBase.link (angle + 20000 spaces)', () => inlineBase.link.exec('[a](<' + ' '.repeat(20000)), 100],
      ['inlineBase.link (text + 20000 spaces)', () => inlineBase.link.exec('[a](x' + ' '.repeat(20000)), 100],
      [
        'inlineBase.link (spaces + quotes 20000)',
        () => inlineBase.link.exec('[a](x' + ' '.repeat(20000) + "'" + ' '.repeat(20000) + "'x"),
        100,
      ],
      ['blockBase.heading (20000 spaces)', () => blockBase.heading.exec('# a' + ' '.repeat(20000) + 'b'), 100],
      ['blockGfm.heading (20000 spaces)', () => blockGfm.heading.exec('# a' + ' '.repeat(20000) + 'b'), 100],
      ['blockGfm.fences regex (4000 backticks)', () => blockGfm.fences.exec(' ' + '`'.repeat(4000) + '\0'), 500],
      ['execFences (20000 backticks)', () => blockLexer.callExecFences(' ' + '`'.repeat(20000) + '\0'), 100],
      [
        'execFences (newline + 20000 backticks)',
        () => blockLexer.callExecFences(' ' + '`'.repeat(20000) + '\n' + '`'.repeat(20000) + 'x'),
        100,
      ],
      ['blockGfm.paragraph (20000 backticks)', () => blockGfm.paragraph.exec('a|b\n' + '`'.repeat(20000) + 'x|'), 100],
      ['execCode (20000 backticks)', () => inlineLexer.callExecCode('`'.repeat(20000) + 'x'), 100],
    ];

    it.each(directRuleChecks)('matches %s quickly', (_label, run, maxMs) => {
      const start = Date.now();
      run();
      expect(Date.now() - start).toBeLessThan(maxMs);
    });

    it('handles non-GFM and breaks modes quickly', () => {
      const inputs = [
        '[a](' + ' '.repeat(4000),
        '# a' + ' '.repeat(4000) + 'b',
        ' ' + '`'.repeat(4000) + '\0',
        'a ' + '`'.repeat(4000) + 'x',
      ];
      for (const input of inputs) {
        const start = Date.now();
        Marked.parse(input, { gfm: false });
        Marked.parse(input, { gfm: true, breaks: true, tables: false });
        Marked.parse(input, { gfm: false, pedantic: true });
        expect(Date.now() - start).toBeLessThan(200);
      }
    });

    it('preserves output for unmatched backtick runs in inline text', () => {
      expect(Marked.parse('a ````x')).toBe('<p>a ````x</p>\n');
      expect(Marked.parse('a ```foo``bar')).toBe('<p>a <code>`foo</code>bar</p>\n');
    });
  });
});

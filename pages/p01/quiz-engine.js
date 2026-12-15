/* =========================================================
   听写闯关 · 抽词与评分（纯逻辑，状态由主文件的 QZ 持有）
   ========================================================= */
window.DictQuiz = (function () {

  const COUNT = 10;               // 每次闯关抽几个词

  /** 全部 250 个词 */
  function allWords() {
    if (window.WORDS_AUDIO && WORDS_AUDIO.length) return WORDS_AUDIO.slice();
    const out = [];
    ((window.TABLES && TABLES.words) || []).forEach(g =>
      g.words.forEach(w => out.push(Object.assign({ lesson: g.lesson }, w))));
    return out;
  }

  /** 某节课 / 某个语文园地 的全部词语（按词语表顺序） */
  function wordsOf(group) {
    if (!group) return [];
    const g = String(group);
    return allWords().filter(w => String(w.lesson) === g);
  }

  /** 词语表里出现过的所有组，按教材顺序 */
  function groups() {
    const out = [];
    allWords().forEach(w => { if (out.indexOf(w.lesson) < 0) out.push(w.lesson); });
    return out;
  }

  /** 随机抽 n 个不重复的词 */
  function pick(n) {
    const pool = allWords();
    const out = [];
    const used = new Set();
    let guard = 0;
    while (out.length < n && guard < 5000) {
      guard++;
      const idx = Math.floor(Math.random() * pool.length);
      if (used.has(idx)) continue;
      used.add(idx);
      out.push(pool[idx]);
    }
    return out;
  }

  /** 朗读某个词（slow=true 用慢速版）；音频取不到时退回浏览器 TTS */
  function say(word, i, slow) {
    if (!word) return;
    const src = 'audio/' + (slow ? 's' : 'w') + String(i).padStart(3, '0') + '.mp3';
    if (window.__curAudio) { try { window.__curAudio.pause(); } catch (e) {} }
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) {} }
    if (window.__playAudio) {
      window.__playAudio(src).then(ok => { if (!ok && window.__speak) window.__speak(word); });
    } else if (window.__speak) {
      window.__speak(word);
    }
  }

  /**
   * 评分：把每个字的笔画换算到 1024 笔顺坐标系后送进评分引擎
   * @param {string} word 词语
   * @param {number} nChars 字数
   */
  function grade(word, nChars) {
    if (!word) return null;
    const chars = String(word).split('');
    const perChar = [];
    for (let i = 0; i < chars.length; i++) {
      const strokes = window.__padCellStrokes(i);
      perChar.push(strokes.length ? window.__padCellTo1024(strokes, i) : []);
    }
    return window.HanziScore.scoreWord(word, perChar);
  }

  return { COUNT, allWords, wordsOf, groups, pick, say, grade };
})();

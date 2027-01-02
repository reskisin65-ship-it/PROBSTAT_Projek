const $ = (id) => document.getElementById(id);

const ui = {
  host: $('guided-scene'),
  count: $('guided-step-count'),
  percent: $('guided-progress-percent'),
  bar: $('guided-progress-bar'),
  title: $('guided-step-title'),
  description: $('guided-step-description'),
  math: $('guided-step-math'),
  note: $('guided-step-note'),
  caption: $('guided-scene-caption'),
  previous: $('guided-prev'),
  next: $('guided-next'),
  play: $('guided-play'),
  final: $('guided-final-message')
};

if (Object.values(ui).every(Boolean)) {
  const TOTAL_STEPS = 6;
  const COLORS = {
    red: '#e75059',
    merah: '#e75059',
    blue: '#368ce8',
    biru: '#368ce8',
    yellow: '#f2c94c',
    kuning: '#f2c94c',
    white: '#f7f8fb',
    putih: '#f7f8fb',
    green: '#3bb987',
    hijau: '#3bb987',
    purple: '#9b75db',
    orange: '#f2934b',
    black: '#283342',
    gray: '#aeb8c2',
    gold: '#d8ad4c',
    neutral: '#6f8aa6'
  };

  let currentProblem = null;
  let currentStep = 0;
  let autoPlayTimer = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function getKnown(problem) {
    if (problem.aiSolution) return problem.aiSolution.known;

    const known = [];
    if (problem.model === 'dice' || problem.model === 'dice-single') {
      const count = problem.diceCount || (problem.model === 'dice-single' ? 1 : 2);
      known.push(`${count} dadu, masing-masing memiliki 6 sisi.`);
    }
    if (problem.model === 'balls' && problem.counts) {
      const wrap = element('div', 'guided-mixed-wrap');
      const pile = element('div', 'guided-object-pile guided-mixed-pile');
      let totalBalls = 0;
      let favorableBalls = 0;
      for (const [color, count] of Object.entries(problem.counts)) {
        if (!count) continue;
        totalBalls += count;
        if (color === problem.target) favorableBalls += count;
        for (let i = 0; i < Math.min(count, 60); i += 1) {
          const shape = element('span', `guided-object-shape shape-sphere${color === problem.target && slideIndex >= 3 ? ' circled' : ''}`);
          shape.style.backgroundColor = COLORS[color] || COLORS.neutral;
          if (color === 'putih') shape.classList.add('light-object');
          shape.setAttribute('aria-hidden', 'true');
          pile.appendChild(shape);
        }
      }
      wrap.appendChild(pile);
      const legend = element('div', 'guided-mixed-legend');
      for (const [color, count] of Object.entries(problem.counts)) {
        if (!count) continue;
        const item = element('span', 'guided-legend-item');
        const dot = element('i', '');
        dot.style.backgroundColor = COLORS[color] || COLORS.neutral;
        item.append(dot, document.createTextNode(`${count} bola ${color}`));
        legend.appendChild(item);
      }
      wrap.appendChild(legend);
      if (slideIndex >= 3 && totalBalls > 0) {
        const pct = (favorableBalls / totalBalls * 100).toFixed(2).replace(/\.00$/, '');
        wrap.appendChild(element('div', 'guided-mixed-count',
          `Yang dilingkari ada ${favorableBalls} dari ${totalBalls} bola, jadi peluangnya ${favorableBalls}/${totalBalls} = ${pct}%`));
      }
      container.appendChild(wrap);
      return;
    }

    if (!Array.isArray(problem.sample) || !problem.sample.length) return;
    let items = problem.sample;
    if (slideIndex >= 2) items = items.filter((item) => item.favorable);
    const limit = slideIndex === 1 ? 36 : 24;
    const grid = element('div', 'guided-sample-grid');
    for (const item of items.slice(0, limit)) {
      const values = item.values || (
        Number.isInteger(item.first) ? [item.first, item.second] : null
      );
      let label = item.value ?? '';
      if (values) {
        const operator = problem.interpretation?.eventType === 'product_equals' ? ' × ' : ' + ';
        label = values.join(operator);
      }
      const chip = element('span', `guided-sample-chip${item.favorable && slideIndex >= 1 ? ' favorable' : ''}`, label);
      grid.appendChild(chip);
    }
    if (items.length > limit) {
      grid.appendChild(element('span', 'guided-sample-more', `+${items.length - limit} hasil lainnya`));
    }
    container.appendChild(grid);
  }

  function renderIllustration(problem, slideIndex) {
    const root = element('div', 'guided-slide-content');
    const title = problem.aiSolution?.visualization?.title ||
      (problem.model === 'balls' ? 'Komposisi objek' : 'Gambaran ruang sampel');
    root.appendChild(element('div', 'guided-illustration-title', title));
    addObjects(problem, slideIndex, root);
    if (problem.aiSolution?.visualization?.caption) {
      root.appendChild(element('p', 'guided-illustration-caption', problem.aiSolution.visualization.caption));
    }
    return root;
  }

  function renderContent(slide) {
    const content = element('div', 'guided-slide-copy');
    if (slide.content.type === 'list') {
      const list = element('ul', 'guided-slide-list');
      for (const item of slide.content.items) {
        list.appendChild(element('li', '', item));
      }
      content.appendChild(list);
    } else if (slide.content.type === 'result') {
      for (const [index, item] of slide.content.items.entries()) {
        content.appendChild(element('div', `guided-result-line${index === 1 ? ' primary' : ''}`, item));
      }
    } else {
      content.appendChild(element('p', 'guided-slide-quote', slide.content.text));
    }
    return content;
  }

  function updateStep() {
    if (!currentProblem) return;
    const steps = getSlides(currentProblem);
    const step = steps[currentStep];
    const stepNumber = currentStep + 1;
    const progress = Math.round(stepNumber / steps.length * 100);

    ui.count.textContent = `LANGKAH ${stepNumber} DARI ${steps.length}`;
    ui.percent.textContent = `${progress}%`;
    ui.bar.style.width = `${progress}%`;
    ui.title.textContent = step.title;
    ui.description.textContent = step.description;
    ui.math.textContent = step.math;
    ui.note.textContent = step.note;
    ui.caption.textContent = step.caption;
    ui.previous.disabled = currentStep === 0;
    ui.next.disabled = currentStep === steps.length - 1;
    ui.final.classList.toggle('visible', currentStep === steps.length - 1);
    ui.host.replaceChildren(renderIllustration(currentProblem, currentStep), renderContent(step));
  }

  function stopAutoPlay() {
    if (autoPlayTimer !== null) {
      clearInterval(autoPlayTimer);
      autoPlayTimer = null;
    }
    ui.play.textContent = '▶ Putar otomatis';
  }

  function goNext() {
    if (currentStep < TOTAL_STEPS - 1) {
      currentStep += 1;
      updateStep();
    } else {
      stopAutoPlay();
    }
  }

  function goPrevious() {
    if (currentStep > 0) {
      currentStep -= 1;
      updateStep();
    }
    stopAutoPlay();
  }

  function toggleAutoPlay() {
    if (autoPlayTimer !== null) {
      stopAutoPlay();
      return;
    }
    if (currentStep >= TOTAL_STEPS - 1) {
      currentStep = 0;
      updateStep();
    }
    ui.play.textContent = 'Ⅱ Jeda';
    autoPlayTimer = setInterval(() => {
      if (currentStep >= TOTAL_STEPS - 1) {
        stopAutoPlay();
        return;
      }
      goNext();
    }, 3500);
  }

  function loadProblem(problem) {
    stopAutoPlay();
    currentProblem = problem;
    currentStep = 0;
    ui.final.classList.remove('visible');
    updateStep();
  }

  ui.previous.addEventListener('click', goPrevious);
  ui.next.addEventListener('click', () => {
    stopAutoPlay();
    goNext();
  });
  ui.play.addEventListener('click', toggleAutoPlay);
  window.addEventListener('probability:solution-ready', (event) => {
    loadProblem(event.detail);
  });
  window.addEventListener('pagehide', () => {
    stopAutoPlay();
  }, { once: true });
}

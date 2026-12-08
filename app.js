(async () => {
  'use strict';
  const content = await (window.JK_EDITOR_READY || Promise.resolve(window.JK_CONTENT));
  const $ = (selector) => document.querySelector(selector);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const bkPortraitPath = (content.writers || []).find(profile => profile.id === 'brandon-bk-klein')?.photo || '';
  const portraitForStory = story => story?.authorId === 'brandon-bk-klein' && bkPortraitPath
    ? String(bkPortraitPath).replace(/^\/?jksportsbook\//, '').replace(/^\/+/, '')
    : '';
  const portraitMarkup = (story, className) => {
    const src = portraitForStory(story);
    return src ? `<img class="${className}" src="${esc(src)}" alt="" loading="lazy" decoding="async">` : '';
  };
  const bylineAvatar = story => {
    const img = portraitMarkup(story, 'byline-avatar-image');
    return img ? `<span class="avatar avatar-photo" aria-hidden="true">${img}</span>` : '<span class="avatar" aria-hidden="true">JK</span>';
  };
  const oddsText = value => Number(value) > 0 ? `+${value}` : String(value).replace('-', '−');
  const money = value => value.toLocaleString('en-US', {style:'currency',currency:'USD'});
  const validUrl = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } };
  const youtubeEmbed = value => { try { const url = new URL(value); return url.protocol === 'https:' && ['www.youtube.com','youtube.com'].includes(url.hostname) && url.pathname.startsWith('/embed/') ? url.href : ''; } catch { return ''; } };
  const youtubeVideoId = value => {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:') return '';
      let id = '';
      if (url.hostname === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] || '';
      else if (['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(url.hostname)) {
        if (url.pathname === '/watch') id = url.searchParams.get('v') || '';
        else if (url.pathname.startsWith('/embed/') || url.pathname.startsWith('/shorts/')) id = url.pathname.split('/')[2] || '';
      }
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    } catch { return ''; }
  };
  const stories = content.stories;
  const storySlug = value => String(value || '').toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const storyPagePath = story => 'stories/' + storySlug(typeof story === 'string' ? story : story?.id) + '/';
  const writerIdFor = story => {
    if (story?.authorId) return String(story.authorId);
    const author = String(story?.author || '').replace(/\s*\|.*$/, '').trim().toLowerCase();
    const normalized = author.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const profiles = Array.isArray(content.writers) ? content.writers : [];
    return profiles.find(writer => writer.id === normalized || String(writer.name || '').toLowerCase() === author)?.id || '';
  };
  const profileForStory = story => (Array.isArray(content.writers) ? content.writers : []).find(writer => writer.id === writerIdFor(story)) || null;
  const writerPagePath = writer => 'personalities.html?person=' + encodeURIComponent(typeof writer === 'string' ? writer : writer?.id || '');
  const mediaPath = value => { const raw = String(value || '').trim(); if (!raw) return ''; if (validUrl(raw)) return raw; return raw.replace(/^\/?jksportsbook\//, '').replace(/^\/+/, ''); };
  const formatPublishedDate = value => { const raw = String(value || '').trim(); if (!raw) return ''; const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/); const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(raw); if (Number.isNaN(date.getTime())) return raw; return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date); };
  const isPublishedStory = story => Boolean(story?.id && story?.title && story?.body && !/^\s*<p>\s*coming soon:/i.test(String(story.body)));
  function relatedForStory(story) {
    const explicit = Array.isArray(story?.relatedStoryIds) ? story.relatedStoryIds.map(id => stories.find(item => item.id === id)).filter(item => item && item.id !== story.id && isPublishedStory(item)) : [];
    if (explicit.length) return explicit.slice(0, 3);
    return stories.filter(item => item.id !== story?.id && isPublishedStory(item) && ((story?.series && item.series === story.series) || (story?.sport && story.sport !== 'All' && item.sport === story.sport) || (story?.sport === 'All' && writerIdFor(story) && writerIdFor(item) === writerIdFor(story)))).slice(0, 3);
  }
  function relatedMarkup(story) {
    const related = relatedForStory(story); if (!related.length) return '';
    return '<section class="article-related" aria-labelledby="article-related-title"><span class="section-kicker">KEEP READING</span><h2 id="article-related-title">Related stories</h2><div class="article-related-grid">' + related.map(item => '<a class="article-related-card" href="' + esc(storyPagePath(item)) + '"><span class="category">' + esc(item.sport) + ' / ' + esc(item.category) + '</span><strong>' + esc(item.title) + '</strong><span class="meta">' + esc(formatPublishedDate(item.publishedAt) || item.author || '') + '</span></a>').join('') + '</div></section>';
  }
  const picks = content.showDemoPicks ? content.demoPicks : content.picks;
  let saved;
  try { const stored = JSON.parse(localStorage.getItem('jk-saved-picks') || '[]'); saved = new Set(Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : []); } catch { saved = new Set(); }
  let activePickFilter = 'All';
  let previousFocus = null;
  let toastTimer;
  const reader = $('#reader-dialog');
  const search = $('#search-dialog');

  const editorialCovers = {
    football: 'assets/uploads/jksb-cover-football.jpg',
    basketball: 'assets/uploads/jksb-cover-basketball.jpg',
    soccer: 'assets/uploads/jksb-cover-soccer.jpg',
    hockey: 'assets/uploads/jksb-cover-hockey.jpg',
    tennis: 'assets/uploads/jksb-cover-tennis.jpg',
    'inside-the-fed': 'assets/uploads/inside-the-fed-beginning.png',
    'consumer-advocacy': 'assets/uploads/jksb-cover-consumer-advocacy.jpg'
  };

  function storyCover(story) {
    const choice = String(story.coverImage || '').toLowerCase();
    if (choice === 'none') return '';
    if (editorialCovers[choice]) return editorialCovers[choice];

    const topic = `${story.sport || ''} ${story.category || ''} ${story.title || ''} ${story.deck || ''}`.toLowerCase();
    if (/\b(tennis|atp|wta|zverev|grand slam)\b/.test(topic)) return editorialCovers.tennis;
    if (/\b(soccer|touchline)\b/.test(topic)) return editorialCovers.soccer;
    if (/\b(fphl|hockey)\b/.test(topic)) return editorialCovers.hockey;
    if (/\b(nba|cbb|basketball)\b/.test(topic)) return editorialCovers.basketball;
    if (/\b(nfl|football|supercontest|raiders|seahawks)\b/.test(topic)) return editorialCovers.football;
    if (/\b(consumer|dealership|automotive|car buying|auto sales|sportsbook)\b/.test(topic)) return editorialCovers['consumer-advocacy'];
    return '';
  }

  function art(story) {
    const cover = storyCover(story);
    if (cover) return `<div class="story-art art-photo" aria-hidden="true"><img src="${cover}" loading="lazy" alt="" width="1200" height="800"></div>`;
    const label = (story.artLabel || '').split('<br>').map(esc).join('<br>');
    if (story.art === 'stadium') return `<div class="story-art art-stadium" aria-hidden="true"><img src="assets/stadium.jpg" loading="lazy" alt="" width="1672" height="941"><span class="art-label">${label}</span></div>`;
    if (story.art === 'court') return `<div class="story-art art-court" aria-hidden="true"><div class="court-lines"></div><div class="basketball"></div><span class="art-label">${label}</span></div>`;
    if (story.art === 'baseball') return '<div class="story-art art-baseball" aria-hidden="true"><div class="diamond"></div><div class="baseball"></div></div>';
    return `<div class="story-art art-playbook" aria-hidden="true"><div class="playbook-lines"></div><svg class="playbook-diagram" viewBox="0 0 250 160"><g><circle cx="35" cy="130" r="7"/><circle cx="80" cy="130" r="7"/><circle cx="125" cy="130" r="7"/><circle cx="170" cy="130" r="7"/><circle cx="215" cy="130" r="7"/><path d="M35 122V70l35-30M62 40h8v8M80 122V86h60V40m-5 7 5-7 5 7M170 122V65l32-28m-9 1 9-1-1 9M111 65l12 12m0-12-12 12M28 38l12 12m0-12L28 50M201 82l12 12m0-12-12 12"/></g></svg><span class="art-label">${label}</span></div>`;
  }

  function setupStoriesCarousel() {
    const track = $('#stories-grid');
    const controls = [...document.querySelectorAll('[data-stories-scroll]')];
    if (!track || !controls.length) return;
    const step = () => {
      const card = track.querySelector('.story-card');
      const styles = getComputedStyle(track);
      const gap = parseFloat(styles.columnGap || styles.gap) || 0;
      return card ? card.getBoundingClientRect().width + gap : track.clientWidth;
    };
    const updateControls = () => {
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      controls.forEach(button => {
        button.disabled = button.dataset.storiesScroll === 'prev'
          ? track.scrollLeft <= 2
          : track.scrollLeft >= maxScroll - 2;
      });
    };
    if (track.dataset.storiesCarouselReady !== 'true') {
      track.dataset.storiesCarouselReady = 'true';
      controls.forEach(button => button.addEventListener('click', () => {
        const direction = button.dataset.storiesScroll === 'next' ? 1 : -1;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.scrollBy({ left: direction * step(), behavior: reducedMotion ? 'auto' : 'smooth' });
      }));
      track.addEventListener('scroll', () => requestAnimationFrame(updateControls), { passive: true });
      window.addEventListener('resize', updateControls);
    }
    updateControls();
  }

  function renderStories(filter = 'All') {
    const filtered = stories.filter(story => (story.type === 'story' || (story.type === 'column' && story.featureInNewsroom === true)) && (filter === 'All' || story.sport === filter));
    // The featured Horse interview already leads the homepage and On the Radar.
    // Show dated stories newest first; leave undated stories after them in their existing order.
    const visible = filtered
      .filter(story => story.id !== 'westgate-supercontest-history')
      .map((story, index) => ({ story, index, timestamp: Date.parse(story.publishedAt || '') }))
      .sort((a, b) => {
        const aHasDate = Number.isFinite(a.timestamp);
        const bHasDate = Number.isFinite(b.timestamp);
        if (aHasDate && bHasDate) return b.timestamp - a.timestamp || a.index - b.index;
        if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
        return a.index - b.index;
      })
      .map(({ story }) => story);
    const track = $('#stories-grid');
    track.innerHTML = visible.map(story => `<a class="story-card" href="${storyPagePath(story)}">${art(story)}<span class="category">${esc(story.sport)} / ${esc(story.category)}</span><h3>${esc(story.title)}</h3><p>${esc(story.deck)}</p><span class="meta story-card-meta">${portraitMarkup(story, "story-author-thumb")}<span class="story-card-meta-text">${esc(story.author)} &nbsp; / &nbsp; ${esc(story.readTime)}${story.publishedAt ? " &nbsp; / &nbsp; " + esc(formatPublishedDate(story.publishedAt)) : ""}</span></span></a>`).join('');
    track.scrollLeft = 0;
    setupStoriesCarousel();
    $('#stories-empty').hidden = visible.length > 0;
    document.querySelectorAll('[data-filter]').forEach(button => { const active = button.dataset.filter === filter; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
    document.querySelectorAll('[data-sport]').forEach(link => link.classList.toggle('active', link.dataset.sport === filter));
  }

  const radarStories = content.radarStoryIds
    ? content.radarStoryIds.map(id => stories.find(story => story.id === id)).filter(Boolean)
    : stories.filter(story => story.type === 'story');
  $('#radar-stories').innerHTML = radarStories.slice(0,4).map((story,index) => `<a class="radar-story" href="${storyPagePath(story)}"><span class="radar-number">0${index+1}</span><div><span class="category">${esc(story.sport)} / ${esc(story.category)}</span><h3>${esc(story.title)}</h3><span class="meta">${esc(story.label)} &nbsp; · &nbsp; ${esc(story.readTime)}</span></div></a>`).join('');
  $('#columns-grid').innerHTML = stories.filter(story => story.type === 'column' || Boolean(story.series)).map(story => `<a class="column-card" href="${storyPagePath(story)}"><span class="column-icon" aria-hidden="true">“</span><span class="category">${esc(story.category)}</span><h3>${esc(story.title)}</h3><p>${esc(story.deck)}</p><div class="column-byline">${bylineAvatar(story)}<span class="byline-name">${esc(story.author)}<small>${esc(story.readTime)} / ${esc(story.label)}${story.publishedAt ? " / " + esc(formatPublishedDate(story.publishedAt)) : ""}</small></span></div></a>`).join('');
  setupPointOfViewCarousel();

  function setupPointOfViewCarousel() {
    const track = $('#columns-grid');
    const controls = [...document.querySelectorAll('[data-pov-scroll]')];
    if (!track || !controls.length) return;
    const step = () => {
      const card = track.querySelector('.column-card');
      const styles = getComputedStyle(track);
      const gap = parseFloat(styles.columnGap || styles.gap) || 0;
      return card ? card.getBoundingClientRect().width + gap : track.clientWidth;
    };
    const updateControls = () => {
      const maxScroll = track.scrollWidth - track.clientWidth;
      controls.forEach(button => {
        button.disabled = button.dataset.povScroll === 'prev'
          ? track.scrollLeft <= 2
          : track.scrollLeft >= maxScroll - 2;
      });
    };
    if (track.dataset.povCarouselReady !== 'true') {
      track.dataset.povCarouselReady = 'true';
      controls.forEach(button => button.addEventListener('click', () => {
        const direction = button.dataset.povScroll === 'next' ? 1 : -1;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.scrollBy({ left: direction * step(), behavior: reducedMotion ? 'auto' : 'smooth' });
      }));
      track.addEventListener('scroll', () => requestAnimationFrame(updateControls), { passive: true });
      window.addEventListener('resize', updateControls);
    }
    updateControls();
  }

  function applySiteCopy() {
    const root = content.siteCopy || {};
    document.querySelectorAll('[data-site-copy]').forEach(node => {
      const value = node.dataset.siteCopy.split('.').reduce((entry, key) => entry && entry[key], root);
      if (typeof value === 'string') {
        if (node instanceof HTMLImageElement) {
          let imagePath = value;
          if (location.hostname.endsWith('jksportsbook.com') && imagePath.startsWith('/jksportsbook/')) imagePath = imagePath.replace(/^\/jksportsbook\//, '/');
          node.src = imagePath;
        } else {
          node.textContent = value;
        }
      }
    });
  }
  function renderColumnSeries() {
    const defaults = {
      jkSportsline: { title: 'JK Sportsline', description: 'A dedicated home for JK Sportsline columns and commentary.' },
      beckerReport: { title: 'The Becker Report', description: 'A dedicated home for The Becker Report and its point of view.' },
      bossartsBoard: { title: "Bossart's Board", description: 'CBB coverage, analysis, and perspective from Bossart.' },
      theTouchline: { title: 'The Touchline', description: 'A weekly look at the matches, moments, and storylines shaping the global game.' },
      bkLastLeg: { title: "BK's Last Leg", description: 'NBA coverage, matchups, and analysis from Brandon “BK” Klein.' }
    };
    for (const [key, seriesId] of [['jkSportsline','jk-sportsline'],['beckerReport','becker-report'],['bossartsBoard','bossarts-board'],['theTouchline','the-touchline'],['bkLastLeg','bk-last-leg']]) {
      const card = document.querySelector('[data-column-series="' + key + '"]');
      if (!card) continue;
      const details = { ...defaults[key], ...(content.columnSeries?.[key] || {}) };
      card.querySelector('.column-series-title').textContent = details.title || defaults[key].title;
      card.querySelector('.column-series-description').textContent = details.description || defaults[key].description;
      const posts = stories.filter(story => story.type === 'column' && story.series === seriesId);
      const list = card.querySelector('.column-series-posts');
      const status = card.querySelector('.column-series-status');
      const visiblePosts = posts.slice(0, 3);
      list.innerHTML = visiblePosts.map(story => '<a class="column-series-post" href="' + storyPagePath(story) + '"><span class="category">' + esc(story.category) + '</span><strong>' + esc(story.title) + '</strong><span class="meta">' + esc(story.author) + ' / ' + esc(story.readTime) + '</span></a>').join('');
      if (posts.length) status.textContent = posts.length + ' ARTICLE' + (posts.length === 1 ? '' : 'S') + ' PUBLISHED' + (posts.length > visiblePosts.length ? ' · LATEST ' + visiblePosts.length + ' SHOWN' : '');
    }
  }
  function setupColumnSeriesCarousel() {
    const track = document.querySelector('[data-column-series-track]');
    if (!track) return;
    const controls = [...document.querySelectorAll('[data-column-series-scroll]')];
    const step = () => {
      const card = track.querySelector('.column-series-card');
      const styles = getComputedStyle(track);
      const gap = parseFloat(styles.columnGap || styles.gap) || 0;
      return card ? card.getBoundingClientRect().width + gap : track.clientWidth;
    };
    const updateControls = () => {
      const maxScroll = track.scrollWidth - track.clientWidth;
      controls.forEach(button => {
        button.disabled = button.dataset.columnSeriesScroll === 'prev'
          ? track.scrollLeft <= 2
          : track.scrollLeft >= maxScroll - 2;
      });
    };
    controls.forEach(button => button.addEventListener('click', () => {
      const direction = button.dataset.columnSeriesScroll === 'next' ? 1 : -1;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.scrollBy({ left: direction * step(), behavior: reducedMotion ? 'auto' : 'smooth' });
    }));
    track.addEventListener('scroll', () => requestAnimationFrame(updateControls), { passive: true });
    window.addEventListener('resize', updateControls);
    updateControls();
  }

  function renderBestBets() {
    const target = $('#bets-ticker-track');
    const bets = Array.isArray(content.bestBets) ? content.bestBets : [];
    if (!target) return;
    const groups = [];
    bets.forEach(bet => {
      if (!bet || !bet.poster || !bet.selection) return;
      const key = String(bet.poster).trim().toLowerCase();
      let group = groups.find(item => item.key === key);
      if (!group) {
        group = { key, poster: bet.poster, bets: [] };
        groups.push(group);
      }
      group.bets.push(bet);
    });
    const items = groups.map(group => `<div class="bet-ticker-group"><strong class="bet-ticker-person">${esc(group.poster)}:</strong><span class="bet-ticker-picks">${group.bets.map((bet, index) => {
      const odds = bet.odds === undefined || bet.odds === null || bet.odds === ''
        ? ''
        : ` <b class="bet-ticker-price">(${esc(oddsText(bet.odds))})</b>`;
      return `${index ? '<span class="bet-ticker-separator" aria-hidden="true"> · </span>' : ''}<span class="bet-ticker-pick">${esc(bet.selection)}${odds}</span>`;
    }).join('')}</span></div>`).join('');
    target.innerHTML = groups.length
      ? `<div class="bets-ticker-marquee"><div class="bets-ticker-sequence">${items}</div><div class="bets-ticker-sequence" aria-hidden="true">${items}</div></div>`
      : '<span class="bets-ticker-loading">No current board posted.</span>';
  }
  function renderFeaturedVideo() {
    const target = $('[data-featured-video]');
    if (!target) return;
    const feature = content.featuredVideo || {};
    const videoId = youtubeVideoId(feature.youtubeUrl || '');
    if (!videoId) return;
    const title = String(feature.title || 'Behold a Pale Horse');
    const badge = String(feature.eyebrow || 'A 65-MINUTE EXCLUSIVE');
    const description = String(feature.description || 'Josh King’s exclusive interview with the most controversial account on X.');
    const watchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoId);
    const thumbnailUrl = 'https://i.ytimg.com/vi/' + encodeURIComponent(videoId) + '/hqdefault.jpg';
    target.innerHTML = '<img class="stadium-image" src="' + esc(thumbnailUrl) + '" alt="' + esc(title) + ' thumbnail" fetchpriority="high" width="480" height="360">' +
      '<div class="lead-shade"></div><div class="lead-top"><span class="tag yellow">' + esc(badge) + '</span><span class="image-index">JKSPORTSBOOK / VIDEO</span></div>' +
      '<div class="lead-copy"><h1><span>' + esc(title) + '</span></h1><p>' + esc(description) + '</p>' +
      '<div class="featured-video-actions"><button class="featured-video-play" type="button" data-play-featured-video aria-label="Play ' + esc(title) + '"><span>PLAY INTERVIEW</span><span class="round-arrow" aria-hidden="true"><svg class="inline-play" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.5 17 10 5 16.5z"/></svg></span></button>' +
      '<a class="featured-video-youtube-link" href="' + esc(watchUrl) + '" target="_blank" rel="noopener noreferrer">OPEN ON YOUTUBE <svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></a></div></div>';
    const dialog = $('#featured-video-dialog');
    const frame = $('#featured-video-frame');
    const dialogTitle = $('#featured-video-dialog-title');
    const sourceLink = $('#featured-video-youtube');
    sourceLink.href = watchUrl;
    sourceLink.addEventListener('click', event => event.stopPropagation());
    dialogTitle.textContent = title;
    target.querySelector('[data-play-featured-video]').addEventListener('click', () => {
      const startSeconds = Math.max(0, Math.floor(Number(feature.startSeconds) || 0));
      const start = startSeconds ? '&start=' + startSeconds : '';
      frame.title = title;
      frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(videoId) + '?autoplay=1&rel=0' + start;
      dialog.showModal();
    });
    $('#featured-video-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { frame.src = 'about:blank'; });
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  }

  function renderPodcast() {
    const episode = content.podcast.episodes[0];
    const videoLink = validUrl(episode?.listenUrl || '');
    const thumbnail = validUrl(episode?.thumbnailUrl || '');
    const video = videoLink ? `<div class="youtube-feature"><div class="youtube-feature-head"><span class="eyebrow">CURRENT EPISODE / YOUTUBE</span><a href="${esc(videoLink)}" target="_blank" rel="noopener noreferrer">OPEN ON YOUTUBE <svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></a></div><a class="youtube-poster" href="${esc(videoLink)}" target="_blank" rel="noopener noreferrer"><img src="${esc(thumbnail)}" alt="Watch ${esc(episode.title)} on YouTube" loading="lazy"><span class="youtube-play" aria-hidden="true"><svg class="inline-play" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.5 17 10 5 16.5z"/></svg></span></a></div>` : '';
    const card = episode
      ? `<div class="episode-card"><div class="episode-icon" aria-hidden="true"><svg class="inline-play" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.5 17 10 5 16.5z"/></svg></div><div class="episode-details"><span class="eyebrow">${esc(episode.number)} / ${esc(episode.duration)}</span><h3>${esc(episode.title)}</h3></div><a class="episode-open" href="#episode/${esc(episode.id)}" aria-label="Open ${esc(episode.title)}"><svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></a></div>`
      : '<div class="episode-card"><div class="episode-icon" aria-hidden="true"><svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></div><div class="episode-details"><span class="eyebrow">THE OPENING CONVERSATION</span><h3>First episode coming soon.</h3></div><a class="episode-open" href="#podcast-info" aria-label="About the JKSPORTSBOOK podcast"><svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></a></div>';
    $('#featured-episode').innerHTML = video + card;
    const links = [['Spotify',content.podcast.spotifyUrl],['Apple Podcasts',content.podcast.appleUrl],['YouTube',content.podcast.youtubeUrl]].filter(([,url])=>validUrl(url));
    if (links.length) $('#podcast-platforms').innerHTML = links.map(([name,url])=>`<a href="${esc(validUrl(url))}" target="_blank" rel="noopener noreferrer">${name} <svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></a>`).join('');
  }

  function renderPicks() {
    if (!$('#picks-list')) return;
    const filtered = picks.filter(pick => activePickFilter === 'All' || (activePickFilter === 'Saved' ? saved.has(pick.id) : pick.sport === activePickFilter));
    $('#picks-list').innerHTML = filtered.map(pick => `<article class="pick-card"><div><div class="pick-meta"><b>${esc(pick.sport)} / ${esc(pick.type)}</b>${content.showDemoPicks ? 'ILLUSTRATIVE EXAMPLE' : esc(pick.postedAt || 'OFFICIAL PICK')}</div><h3>${esc(pick.matchup)}</h3><div class="pick-selection"><strong>${esc(pick.selection)}</strong><span class="odds-badge">${esc(oddsText(pick.odds))}</span><span class="unit-badge">${esc(pick.units)} UNIT${Number(pick.units) === 1 ? '' : 'S'}</span></div></div><div class="pick-controls"><button class="save-pick" data-save="${esc(pick.id)}" aria-pressed="${saved.has(pick.id)}" aria-label="${saved.has(pick.id) ? 'Unsave' : 'Save'} ${esc(pick.selection)}"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M4 2h12v19l-6-4-6 4z"/></svg></button><a class="pick-open" href="#pick/${esc(pick.id)}" aria-label="Read analysis for ${esc(pick.selection)}"><svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></a></div></article>`).join('');
    $('#picks-empty').hidden = filtered.length > 0;
    $('#picks-empty').textContent = activePickFilter === 'Saved' ? 'No saved picks yet. Use the bookmark beside a pick to save it on this device.' : 'No picks posted in this section yet.';
    $('#saved-count').textContent = picks.filter(pick=>saved.has(pick.id)).length;
    if (!content.showDemoPicks) { $('#picks-status').textContent = 'THE OFFICIAL BOARD'; $('#picks-notice').textContent = 'Recorded selections and prices at the time of publication. Odds may change. No outcome is guaranteed.'; }
  }

  function renderResults() {
    if (!$('#results-body')) return;
    const results = content.showDemoPicks ? content.demoResults : content.results;
    $('#results-body').innerHTML = results.map(result => {
      const net = result.result === 'Win' ? Number(result.units) * (Number(result.odds) > 0 ? Number(result.odds)/100 : 100/Math.abs(Number(result.odds))) : result.result === 'Loss' ? -Number(result.units) : 0;
      return `<tr><td>${esc(result.sport)} / ${esc(result.type)}</td><td>${esc(result.selection)}</td><td>${esc(oddsText(result.odds))}</td><td>${esc(result.units)}u</td><td><span class="result-tag ${result.result === 'Win' ? 'win' : ''}">${esc(result.result.toUpperCase())}</span></td><td>${net > 0 ? '+' : ''}${net.toFixed(2)}u</td></tr>`;
    }).join('') || '<tr><td colspan="6">No settled picks yet. Every official result will appear here.</td></tr>';
    if (!content.showDemoPicks) { $('#results-label').textContent = 'OFFICIAL LEDGER'; $('#results-notice').textContent = content.siteCopy?.results?.description || 'The record of published picks, with stake, original odds, and net units. Every win, loss, and push belongs here.'; }
  }

  function showToast(text) { $('#toast').textContent = text; $('#toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(()=>$('#toast').classList.remove('show'),2600); }

  function showReader({id='',title,category,deck,author='JKSPORTSBOOK Desk',authorId='',readTime='',publishedAt='',relatedStoryIds=[],body}) {
    if (search.open) search.close();
    const story = stories.find(item => item.id === id) || { id, title, category, deck, author, authorId, readTime, publishedAt, relatedStoryIds, body };
    const profile = profileForStory(story);
    const authorName = profile?.name || String(author || 'JKSPORTSBOOK Desk');
    const dateLabel = formatPublishedDate(publishedAt);
    const shareButton = id ? '<button class="article-share" type="button" data-share-story="' + esc(id) + '">SHARE STORY <span aria-hidden="true">↗</span></button>' : '';
    const authorCard = profile ? '<aside class="article-author-card" aria-label="About the author">' + (profile.photo ? '<img src="' + esc(mediaPath(profile.photo)) + '" alt="Portrait of ' + esc(profile.name) + '" loading="lazy" decoding="async">' : '') + '<div><span class="section-kicker">ABOUT THE AUTHOR</span><h2>' + esc(profile.name) + '</h2><p>' + esc(profile.role || '') + '</p><a href="' + esc(writerPagePath(profile)) + '">VIEW WRITER PROFILE <span aria-hidden="true">↗</span></a></div></aside>' : '';
    const meta = '<div class="reader-meta"><span>' + (profile ? '<a href="' + esc(writerPagePath(profile)) + '">' + esc(authorName) + '</a>' : esc(authorName)) + (readTime ? ' &nbsp; / &nbsp; ' + esc(readTime) : '') + (dateLabel ? ' &nbsp; / &nbsp; <time datetime="' + esc(publishedAt) + '">' + esc(dateLabel) + '</time>' : '') + '</span>' + shareButton + '</div>';
    $('#reader-content').innerHTML = '<span class="category">' + esc(category) + '</span><h1 id="reader-title">' + esc(title) + '</h1>' + (deck ? '<p class="reader-deck">' + esc(deck) + '</p>' : '') + meta + '<div class="article-body">' + body + '</div>' + authorCard + relatedMarkup(story) + '<div class="reader-end">JKSPORTSBOOK / MORE THAN THE SCORE.</div>';
    if (!reader.open) { previousFocus = document.activeElement; reader.showModal(); }
    reader.scrollTop = 0;
    document.title = title + ' — JKSPORTSBOOK';
  }

  function route() {
    let hash;
    try { hash = decodeURIComponent(location.hash.slice(1)); } catch { hash = ''; }
    if (hash.startsWith('story/')) {
      const story = stories.find(item=>item.id === hash.slice(6));
      if (story) return showReader(story);
      return showReader({title:'This story is not on the desk.',category:'Story not found',body:'<p>The link may have changed. Close this window and browse the latest stories.</p>'});
    }
    if (hash.startsWith('pick/')) {
      const pick = picks.find(item=>item.id === hash.slice(5));
      if (pick) return showReader({title:pick.selection,category:`${pick.sport} / ${pick.type}${content.showDemoPicks ? ' / SAMPLE PICK' : ''}`,deck:pick.matchup,body:`<p><strong>Recorded odds: ${esc(oddsText(pick.odds))} · Stake: ${esc(pick.units)}u</strong></p><p>${esc(pick.body)}</p><p class="reader-note">${content.showDemoPicks ? 'This is a sample layout, not betting advice or a live selection. ' : ''}Odds can change. No pick is guaranteed. You can always choose not to wager.</p>`});
    }
    if (hash.startsWith('episode/')) {
      const episode = content.podcast.episodes.find(item=>item.id === hash.slice(8));
      if (episode) return showReader({title:episode.title,category:`${content.podcast.title} / ${episode.number}`,deck:episode.duration,body:`<p>${esc(episode.description)}</p>${validUrl(episode.audioUrl) ? `<audio controls preload="none" src="${esc(validUrl(episode.audioUrl))}">Your browser does not support audio playback.</audio>` : ''}${validUrl(episode.listenUrl) ? `<a class="external-episode" href="${esc(validUrl(episode.listenUrl))}" target="_blank" rel="noopener noreferrer">LISTEN TO THE EPISODE <span><svg class="inline-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 16 4M6 4h10v10"/></svg></span></a>` : ''}`});
    }
    if (hash === 'podcast-info') return showReader({title:'The conversation is just getting started.',category:'THE JKSPORTSBOOK PODCAST',deck:'Sports, perspective, and room for a different point of view.',body:'<p>The first recording and listening links will appear here when published. Future episodes can be played directly on the site or opened in your preferred podcast app.</p><p>Until then, explore the stories and original columns in the newsroom.</p>'});
    if (hash === 'about') return showReader({title:'Welcome to the opening edition.',category:'ABOUT THIS LAUNCH',body:'<p>JKSPORTSBOOK is a sports publication with sections for original stories, columns, podcasts, and picks.</p><p>The articles in this edition are original launch features. Picks and results marked “sample” are demonstrations. No live sports data, real time odds, or official performance record is presented.</p><p>The first podcast recording and official picks will appear when published. Saved picks stay in this browser on this device. This site has no betting, payment, or account system.</p>'});
    if (reader.open) reader.close();
    document.title = 'JKSPORTSBOOK — More Than the Score';
  }

  function closeReader() { history.replaceState(null,'',location.pathname + location.search); reader.close(); document.title='JKSPORTSBOOK — More Than the Score'; }
  $('#reader-close').addEventListener('click',closeReader);
  reader.addEventListener('cancel',event=>{event.preventDefault();closeReader();});
  reader.addEventListener('close',()=>{ if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true}); });
  reader.addEventListener('click',event=>{if(event.target===reader){const rect=reader.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeReader();}});
  window.addEventListener('hashchange',route);

  document.addEventListener('click',async event=>{
    const filter=event.target.closest('[data-filter]'); if(filter) renderStories(filter.dataset.filter);
    const sport=event.target.closest('[data-sport]'); if(sport) renderStories(sport.dataset.sport);
    const pickFilter=event.target.closest('[data-pick-filter]'); if(pickFilter){ activePickFilter=pickFilter.dataset.pickFilter; document.querySelectorAll('[data-pick-filter]').forEach(button=>{const active=button===pickFilter;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});renderPicks(); }
    const save=event.target.closest('[data-save]'); if(save){ const id=save.dataset.save; if(saved.has(id))saved.delete(id);else saved.add(id);try{localStorage.setItem('jk-saved-picks',JSON.stringify([...saved]));}catch{showToast('Saved for this visit. Browser storage is unavailable.');}renderPicks();const replacement=document.querySelector(`[data-save="${CSS.escape(id)}"]`);if(replacement)replacement.focus({preventScroll:true}); }
    if(event.target.closest('.main-nav a')){$('#main-nav').classList.remove('open');$('#menu-button').setAttribute('aria-expanded','false');}
    const share=event.target.closest('[data-share-story]');
    if(share){
      const story=stories.find(item=>item.id===share.dataset.shareStory);
      if(story){
        const url=new URL(storyPagePath(story),location.href).href;
        try{
          if(navigator.share) await navigator.share({title:story.shareTitle||story.title,text:story.shareDescription||story.deck||'',url});
          else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);showToast('Article link copied.');}
          else {window.prompt('Copy this article link',url);}
        }catch(error){if(error?.name!=='AbortError')showToast('Could not share this link.');}
      }
    }
    if(event.target.closest('.search-result'))search.close();
  });

  $('#menu-button').addEventListener('click',()=>{const open=$('#main-nav').classList.toggle('open');$('#menu-button').setAttribute('aria-expanded',String(open));$('#menu-button').setAttribute('aria-label',open?'Close navigation':'Open navigation');});
  $('#about-open').addEventListener('click',()=>{location.hash='about';});

  function searchStories() {
    const term=$('#search-input').value.trim().toLowerCase();
    const found=stories.filter(story=>`${story.title} ${story.deck} ${story.sport} ${story.category} ${story.author} ${story.label} ${String(story.body || '').replace(/<[^>]*>/g, ' ')}`.toLowerCase().includes(term));
    $('#search-results').innerHTML=`<p class="search-count">${term ? `${found.length} ${found.length===1?'story':'stories'} found` : 'EXPLORE THE NEWSROOM'}</p>`+found.map(story=>`<a class="search-result" href="${storyPagePath(story)}"><span class="category">${esc(story.category)} / ${esc(story.sport==='All'?'JK ORIGINALS':story.sport)}</span><h3>${esc(story.title)}</h3></a>`).join('')+(found.length?'':'<p class="empty-message">No stories found. Try a sport or a different topic.</p>');
  }
  $('#search-open').addEventListener('click',()=>{searchStories();search.showModal();$('#search-input').focus();});
  $('#search-close').addEventListener('click',()=>search.close());
  $('#search-input').addEventListener('input',searchStories);

  $('#odds-form').addEventListener('submit',event=>{
    event.preventDefault();
    const odds=Number($('#odds').value),stake=Number($('#stake').value);
    if(!Number.isFinite(odds)||!Number.isInteger(odds)||Math.abs(odds)<100){$('#calculator-result').innerHTML='<small>Please enter whole American odds of −100 or lower, or +100 or higher.</small>';$('#odds').focus();return;}
    if(!Number.isFinite(stake)||stake<=0||stake>1000000){$('#calculator-result').innerHTML='<small>Enter a stake between $0.01 and $1,000,000.</small>';$('#stake').focus();return;}
    const profit=stake*(odds>0?odds/100:100/Math.abs(odds));
    $('#calculator-result').innerHTML=`<span>Potential profit</span><strong>${money(profit)}</strong><small>Total return: ${money(stake+profit)} · Includes your ${money(stake)} stake</small>`;
  });

  $('#year').textContent = new Date().getFullYear();
  applySiteCopy();const requestedSport = new URLSearchParams(location.search).get('sport');
  const validSports = ['NFL','NBA','College','MLB','Soccer'];
  renderStories(validSports.includes(requestedSport) ? requestedSport : 'All');renderFeaturedVideo();renderPodcast();renderColumnSeries();setupColumnSeriesCarousel();renderPicks();renderResults();renderBestBets();route();
})();

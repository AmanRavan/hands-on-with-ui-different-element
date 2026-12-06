/**
 * Visuals + fun metadata for couple games (emoji art + hue — no heavy image downloads).
 */
(function () {
  const KICKER_EMOJI = {
    Conversation: "💬",
    Guessing: "🎯",
    "Date night": "🌙",
    "Text / online": "📱",
    "Quiet night": "🕯️",
    "Truth or Dare": "🎲",
    "Hot & flirty": "🔥",
    "Intimate play": "💞",
    "Board night": "♟️",
    "Couch co-op": "🎮",
    "Getting comfortable": "🕊️",
    "Know you better": "🔍",
    "Deep bond": "🌊",
    "Arranged → bond": "🪷",
    "Heart & heat": "🌶️",
    "Extra spicy": "🔥",
    "Laugh together": "😂",
    "First times": "💋",
  };

  const KICKER_HUE = {
    Conversation: 340,
    Guessing: 200,
    "Date night": 280,
    "Text / online": 190,
    "Quiet night": 30,
    "Truth or Dare": 15,
    "Hot & flirty": 350,
    "Intimate play": 320,
    "Board night": 150,
    "Couch co-op": 250,
    "Getting comfortable": 160,
    "Know you better": 210,
    "Deep bond": 230,
    "Arranged → bond": 310,
    "Heart & heat": 355,
    "Extra spicy": 5,
    "Laugh together": 45,
    "First times": 340,
  };

  const ID_EMOJI = {
    twenty: "❓",
    rather: "⚖️",
    whatif: "🌌",
    rapid: "⚡",
    daily: "☀️",
    knowme: "🧠",
    mirror: "🪞",
    timeline: "⏳",
    mostlikely: "👉",
    ginrummy: "🃏",
    never: "🙈",
    ladder: "🪜",
    twolies: "🤥",
    taste: "👅",
    quiz5: "5️⃣",
    scavenger: "📸",
    songswap: "🎵",
    puzzle: "🧩",
    story: "📖",
    rose: "🌹",
    alphabet: "🔤",
    "tod-classic": "🎭",
    "tod-funny": "😂",
    "tod-deep": "🌊",
    "tod-romantic": "💘",
    "tod-spicy": "🌶️",
    "tod-dares": "🎪",
    "hot-tod": "💋",
    "hot-never": "🌑",
    "hot-rather": "😏",
    "bond-yesno": "🕊️",
    "bond-yesno-deep": "🪜",
    "bond-yesno-spicy": "💋",
    "bond-rather": "🌱",
    "bond-rather-deep": "💍",
    "bond-rather-spicy": "🔥",
    "bond-never": "🙈",
    "bond-never-deep": "🫀",
    "bond-never-spicy": "🌑",
    "bond-likely": "👉",
    "bond-likely-deep": "🧭",
    "bond-likely-spicy": "😏",
    "arrange-yesno": "🪷",
    "arrange-rather": "🛤️",
    "arrange-rather-spicy": "🔒",
    "know-yesno": "🔍",
    "know-yesno-spicy": "💗",
    "share-never": "📖",
    "forever-yesno": "♾️",
    "forever-rather": "🏡",
    "forever-rather-spicy": "✨",
    "rapid-deep": "⚡",
    "rapid-spicy": "🌶️",
    "spice-yesno-hot": "🌡️",
    "spice-yesno-wild": "🃏",
    "spice-rather-hot": "🔥",
    "spice-rather-wild": "✨",
    "spice-never-hot": "🌶️",
    "spice-never-wild": "😈",
    "spice-likely-hot": "🗺️",
    "spice-likely-wild": "🌪️",
    "spice-greenlight": "🟢",
    "spice-tempo": "🎚️",
    "spice-afterglow": "😌",
    "spice-signals": "📶",
    "knock-1000": "🚪",
    "firsttime": "😘",
    "dumb-charades": "🎬",
    "first-times": "💋",
    "hot-flirtyq": "💌",
    "hot-cinema": "🎬",
    "hot-quiz": "💗",
    "hot-distance": "📡",
    "hot-stripgame": "👗",
    "hot-dice": "🎲",
    "hot-taste": "🍯",
    "hot-timer": "⏱️",
    "hot-ynm": "✅",
    "hot-massage": "💆",
    "hot-twotouch": "😘",
    "hot-reverse": "🎧",
    "int-admirer": "🕵️",
    "int-kissing": "😚",
    "int-blinddate": "🕶️",
    "int-fantasybox": "🎁",
    "int-paint": "🎨",
    "int-scrabble": "🔤",
    "int-twister": "🌀",
    "int-movie": "🎥",
    "int-ticking": "💣",
    "int-tickle": "🪶",
    "int-treasure": "🗺️",
    "int-numberjar": "🫙",
    "int-mmmm": "😍",
    "int-storyheat": "📝",
    "int-temp": "🧊",
    "int-stoplight": "🚦",
    "int-massage": "🫒",
    "int-cook": "🍳",
    "int-monop": "🏠",
    "board-hive": "🐝",
    "board-fox": "🦊",
    "board-codenames": "🕵️‍♀️",
    "board-hardback": "📚",
    "board-loveletter": "✉️",
    "board-catlady": "🐱",
    "board-kodama": "🌳",
    "board-patchwork": "🧵",
    "board-clever": "🦊",
    "board-jaipur": "🐪",
    "board-picks": "🎯",
    "couch-ittakestwo": "👫",
    "couch-overcooked": "🔥",
    "couch-unravel": "🧶",
    "couch-stardew": "🌾",
    "couch-movingout": "🛋️",
    "couch-lovers": "🚀",
    "couch-rayman": "🏃",
    "couch-snipperclips": "✂️",
    "couch-boomerang": "🪃",
    "couch-portal": "🔵",
    "couch-wayout": "🔓",
    "couch-picks": "🕹️",
  };

  function enrich(g) {
    const emoji = ID_EMOJI[g.id] || KICKER_EMOJI[g.kicker] || "✨";
    const hue = KICKER_HUE[g.kicker] != null ? KICKER_HUE[g.kicker] : 330;
    g.emoji = emoji;
    g.hue = hue;
    g.artStyle =
      "background:linear-gradient(145deg,hsl(" +
      hue +
      " 70% 92%),hsl(" +
      ((hue + 40) % 360) +
      " 65% 84%));";
    return g;
  }

  if (Array.isArray(window.COUPLE_GAMES)) {
    window.COUPLE_GAMES.forEach(enrich);
  }

  window.gameVisual = {
    enrich: enrich,
    emojiFor: function (g) {
      return (g && g.emoji) || ID_EMOJI[g && g.id] || "✨";
    },
    artStyleFor: function (g) {
      if (g && g.artStyle) return g.artStyle;
      enrich(g || {});
      return g.artStyle || "";
    },
  };
})();

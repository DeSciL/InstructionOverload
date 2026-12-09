/* =====================================================================
   ABLAUF DER STUDIE (jsPsych 8)
   Normalerweise musst du hier nichts ändern. Texte stehen in texte.js,
   Einstellungen in config.js, Anleitungen in anleitungen.js.

   Ablauf gemäss Ethikantrag 2.2:
     0. Begrüssung
     1. Technische Prüfung (Computer, Fenstergrösse)
     2. Studieninformation und Einverständnis
     3. Angaben zur Person (Alter, Geschlecht, Wohnland, Muttersprache) und Brettspielaffinität
     4. Drei Spielanleitungen (lesen, Verständlichkeit, Cognitive Load, Verständnisfragen)
     5. Lesefertigkeit (SLS-Berlin)
     6. Arbeitsgedächtnis (Word Span Task)
     6b. Offene Frage («Möchten Sie uns noch etwas mitteilen?»)
     7. Daten speichern, Abschlussseite mit Link zur Verlosung

   Test-Links:
     index.html?test=1            -> speichert nichts online, CSV-Download am Ende
     index.html?test=1&gruppe=5   -> Sequenzgruppe 5 erzwingen
   ===================================================================== */

const STUDIEN_VERSION = "0.7";
const URL_PARAMS = new URLSearchParams(window.location.search);
// Läuft die Studie auf JATOS? (jatos.js wird nur dort bereitgestellt)
const AUF_JATOS = typeof jatos !== "undefined";
const TESTMODUS = URL_PARAMS.get("test") === "1" || (!AUF_JATOS && !CONFIG.DATAPIPE_ID);

/** Liest einen URL-Parameter. Auf JATOS stehen die Parameter des Studienlinks
    (z. B. …/publix/CODE?debug=1) in jatos.urlQueryParameters. */
function urlParameter(name) {
  if (URL_PARAMS.has(name)) return URL_PARAMS.get(name);
  const jp = AUF_JATOS ? jatos.urlQueryParameters : null;
  return jp && jp[name] !== undefined ? String(jp[name]) : null;
}

// Debug-Modus (?debug=1): keine Mindestlesezeit, Daten werden trotzdem gespeichert
// (Spalte debug = true, damit diese Durchgänge später entfernt werden können).
// Wird in modusBestimmen() gesetzt, weil die JATOS-Parameter erst nach jatos.onLoad bereitstehen.
let DEBUG = false;
let MIN_LESEZEIT_MS = CONFIG.MIN_LESEZEIT_S * 1000;
function modusBestimmen() {
  DEBUG = urlParameter("debug") === "1";
  const ohneLesezeit = DEBUG || (TESTMODUS && urlParameter("schnell") === "1");
  MIN_LESEZEIT_MS = ohneLesezeit ? 0 : CONFIG.MIN_LESEZEIT_S * 1000;
}

/* ---------------- Hilfsfunktionen ---------------- */

function mischen(liste) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function zufallsId(laenge = 12) {
  const zeichen = "abcdefghijkmnpqrstuvwxyz23456789";
  let id = "";
  for (let i = 0; i < laenge; i++) id += zeichen[Math.floor(Math.random() * zeichen.length)];
  return id;
}

function normalisieren(wort) {
  return wort.trim().toLowerCase().replace(/[.,;:!?"«»]/g, "");
}

/** Bestimmt die Sequenzgruppe (1–8). */
async function gruppeBestimmen() {
  const ausUrl = parseInt(urlParameter("gruppe"), 10);
  if (ausUrl >= 1 && ausUrl <= 8) return { gruppe: ausUrl, quelle: "url" };

  // Ausgeglichene Zuteilung über DataPipe (dort 8 Bedingungen einstellen)
  if (!TESTMODUS && !AUF_JATOS && typeof jsPsychPipe !== "undefined") {
    try {
      const c = await jsPsychPipe.getCondition(CONFIG.DATAPIPE_ID);
      if (Number.isInteger(c) && c >= 0) return { gruppe: (c % 8) + 1, quelle: "datapipe" };
    } catch (e) {
      console.warn("DataPipe-Zuteilung fehlgeschlagen, Zufallszuteilung:", e);
    }
  }
  return { gruppe: Math.floor(Math.random() * 8) + 1, quelle: "zufall" };
}

/** HTML für eine Spielanleitung (Bilder der Seiten oder Platzhalter). */
function anleitungHTML(spielNr, bedingung) {
  const spiel = ANLEITUNGEN[spielNr];
  const seiten = (spiel.versionen[bedingung] || []);
  if (seiten.length > 0) {
    return `<div class="anleitung">` +
      seiten.map((src, i) => `<img src="${src}" alt="${spiel.titel}, Seite ${i + 1}">`).join("") +
      `</div>`;
  }
  const b = CONFIG.BEDINGUNGEN[bedingung];
  return `<div class="anleitung platzhalter">
      <h2>${spiel.titel}</h2>
      <p><strong>[[Platzhalter – Anleitung folgt]]</strong></p>
      <p>Spiel ${spielNr}, Version ${bedingung}:<br>
      Kohärenz: ${b.kohaerenz} · Beispiele: ${b.beispiel} · Bilder: ${b.bild}</p>
      <p>Bilddateien in js/anleitungen.js bei «${spielNr}», Version ${bedingung} eintragen.</p>
    </div>`;
}

/** Fügt den Aufmerksamkeitscheck des Spiels (Index i) in eine Skala ein, falls er dorthin gehört. */
function mitAufmerksamkeitscheck(fragen, skala, i, labels) {
  const ak = TEXTE.aufmerksamkeit[i];
  if (!ak || ak.skala !== skala) return fragen;
  const neu = fragen.slice();
  const pos = Math.min(ak.position ?? neu.length, neu.length);
  neu.splice(pos, 0, { name: ak.name, prompt: ak.prompt, labels: labels, required: true });
  return neu;
}

/** Wertet den Aufmerksamkeitscheck in den Daten eines Skalen-Trials aus. */
function aufmerksamkeitAuswerten(d, skala, i) {
  const ak = TEXTE.aufmerksamkeit[i];
  if (!ak || ak.skala !== skala) return;
  d.ak_name = ak.name;
  d.ak_antwort = d.response[ak.name];
  d.ak_bestanden = d.ak_antwort === ak.erwartet;
}

/* ---------------- Aufbau des Ablaufs ---------------- */

function ablaufErstellen(jsPsych, gruppe, teilnahmeId) {
  const timeline = [];
  const ende = (antwort) => jsPsych.data.get().filter({ aufgabe: antwort }).last(1).values()[0];

  /* 0. Begrüssung */
  timeline.push({
    type: jsPsychHtmlButtonResponse,
    stimulus: TEXTE.willkommen(),
    choices: ["Los geht's"],
    data: { aufgabe: "willkommen" },
  });

  /* 1. Technische Prüfung */
  timeline.push({
    type: jsPsychBrowserCheck,
    minimum_width: CONFIG.MIN_BREITE,
    minimum_height: CONFIG.MIN_HOEHE,
    inclusion_function: (d) => d.mobile === false,
    exclusion_message: (d) => d.mobile
      ? "<p>Diese Studie ist nur an einem Computer oder Laptop möglich. Bitte öffnen Sie den Link an einem Computer.</p>"
      : "<p>Ihr Browserfenster ist leider zu klein für diese Studie. Bitte nehmen Sie an einem grösseren Bildschirm teil.</p>",
    window_resize_message: `<p>Ihr Browserfenster ist zu klein. Bitte vergrössern Sie es, bis diese Meldung verschwindet.</p>
      <p>Mindestgrösse: <span id="browser-check-min-width"></span> × <span id="browser-check-min-height"></span> Pixel<br>
      Aktuell: <span id="browser-check-actual-width"></span> × <span id="browser-check-actual-height"></span> Pixel</p>`,
    resize_fail_button_text: "Ich kann das Fenster nicht vergrössern",
    data: { aufgabe: "browser_check" },
  });

  /* 2. Einverständnis */
  timeline.push({
    type: jsPsychSurveyHtmlForm,
    html: TEXTE.einverstaendnis(),
    button_label: "Weiter",
    data: { aufgabe: "einverstaendnis" },
  });

  /* 3a. Angaben zur Person (unter 18: Abbruch ohne Speicherung) */
  timeline.push({
    type: jsPsychSurveyHtmlForm,
    html: TEXTE.person,
    button_label: "Weiter",
    data: { aufgabe: "person" },
    on_finish: (d) => {
      d.alter = parseInt(d.response.alter, 10);
      d.geschlecht = d.response.geschlecht;
      const r = d.response;
      d.wohnland = r.wohnland === "anderes" ? (r.wohnland_andere || "").trim() : r.wohnland;
      d.muttersprache = r.muttersprache === "andere" ? (r.muttersprache_andere || "").trim() : r.muttersprache;
      if (!(d.alter >= 18)) jsPsych.abortExperiment(TEXTE.zu_jung);
    },
  });

  /* 3b. Brettspielaffinität */
  timeline.push({
    type: jsPsychSurveyMultiChoice,
    preamble: "<h2>Ihre Erfahrung mit Brettspielen</h2>",
    questions: TEXTE.brettspiel.map((f) => ({ name: f.name, prompt: f.prompt, options: f.options, required: true })),
    button_label: "Weiter",
    data: { aufgabe: "brettspiel" },
  });

  /* 4. Drei Spielanleitungen */
  // Spiel k bekommt die Bedingung aus Spalte k des Youden Square;
  // danach wird (optional) die Lesereihenfolge der drei Paare gemischt.
  let paare = CONFIG.SPIELE.map((spielNr, k) => ({ spielNr, bedingung: CONFIG.YOUDEN[gruppe][k] }));
  if (CONFIG.REIHENFOLGE_ZUFAELLIG) paare = mischen(paare);
  paare.forEach(({ spielNr, bedingung }, i) => {
    const b = CONFIG.BEDINGUNGEN[bedingung];
    const info = {
      position: i + 1,
      spiel: spielNr,
      spiel_titel: ANLEITUNGEN[spielNr].titel,
      bedingung: bedingung,
      kohaerenz: b.kohaerenz,
      beispiel: b.beispiel,
      bild: b.bild,
    };

    timeline.push({
      type: jsPsychHtmlButtonResponse,
      stimulus: `<div class="textseite">
          ${i > 0 ? "<p>Wenn Sie möchten, können Sie jetzt eine kurze Pause machen.</p>" : ""}
          <h2>Spielanleitung ${i + 1} von ${CONFIG.SPIELE.length}</h2>
          <p>Lesen Sie die folgende Spielanleitung in Ihrem eigenen Tempo so, dass Sie das Spiel anschliessend
          spielen könnten. Wenn Sie fertig sind, klicken Sie unten auf «Weiter».</p>
          <p>Bitte beachten Sie: Danach können Sie nicht mehr zur Anleitung zurückkehren.</p>
        </div>`,
      choices: ["Anleitung anzeigen"],
      data: { ...info, aufgabe: "anleitung_intro" },
    });

    timeline.push({
      type: jsPsychHtmlButtonResponse,
      stimulus: anleitungHTML(spielNr, bedingung),
      choices: ["Ich habe die Anleitung gelesen – weiter"],
      data: { ...info, aufgabe: "lesen", min_lesezeit_s: MIN_LESEZEIT_MS / 1000 },
      // Unsichtbarer Timer: Button erst nach der Mindestlesezeit aktiv
      on_load: () => {
        const knoepfe = document.querySelectorAll(".jspsych-content button");
        knoepfe.forEach((k) => { k.disabled = true; });
        setTimeout(() => knoepfe.forEach((k) => { k.disabled = false; }), MIN_LESEZEIT_MS);
      },
      on_finish: (d) => { d.lesezeit_s = Math.round(d.rt / 100) / 10; },
    });

    timeline.push({
      type: jsPsychSurveyLikert,
      preamble: `<h2>Wie verständlich war die Anleitung zu «${info.spiel_titel}»?</h2>
                 <p>Bitte geben Sie an, wie sehr die folgenden Aussagen auf Sie zutreffen.</p>`,
      questions: mitAufmerksamkeitscheck(TEXTE.verstaendlichkeit.map((it) => ({
        name: it.name, prompt: it.prompt, labels: TEXTE.skala5, required: true,
      })), "verstaendlichkeit", i, TEXTE.skala5),
      randomize_question_order: true,
      button_label: "Weiter",
      data: { ...info, aufgabe: "verstaendlichkeit" },
      on_finish: (d) => aufmerksamkeitAuswerten(d, "verstaendlichkeit", i),
    });

    timeline.push({
      type: jsPsychSurveyLikert,
      preamble: `<h2>Wie anstrengend war das Lesen?</h2>
                 <p>Bitte beziehen Sie sich auf die Anleitung zu «${info.spiel_titel}».</p>`,
      questions: mitAufmerksamkeitscheck(TEXTE.clq.map((it) => ({
        name: it.name, prompt: it.prompt, labels: TEXTE.clq_skala, required: true,
      })), "clq", i, TEXTE.clq_skala),
      button_label: "Weiter",
      data: { ...info, aufgabe: "cognitive_load" },
      on_finish: (d) => aufmerksamkeitAuswerten(d, "clq", i),
    });

    const fragen = VERSTAENDNISFRAGEN[spielNr];
    timeline.push({
      type: jsPsychSurveyMultiChoice,
      preamble: `<h2>Fragen zu den Regeln von «${info.spiel_titel}»</h2>`,
      questions: fragen.map((f, k) => ({
        name: `vf${k + 1}`, prompt: f.frage, options: f.optionen, required: true,
      })),
      button_label: "Weiter",
      data: { ...info, aufgabe: "verstaendnisfragen" },
      on_finish: (d) => {
        d.vf_richtig = fragen.filter((f, k) => d.response[`vf${k + 1}`] === f.korrekt).length;
        d.vf_anzahl = fragen.length;
      },
    });
  });

  /* 5. Lesefertigkeit (SLS-Berlin)
     Nach Testbeschreibung: 10 Übungssätze mit Rückmeldung (Hinweis nach 7 s),
     77 Testsätze in fester Reihenfolge, je 1500 ms Fixationskreuz, Antwort mit
     den Tasten C (falsch) / V (richtig), keine Zeitbegrenzung pro Satz.
     Score = richtig beurteilte Sätze innerhalb von 3 Minuten reiner Lesezeit
     (ohne Fixationskreuz); das Zeitfenster wird nicht angekündigt und die
     Aufgabe nicht unterbrochen. Version «S»: Ende 10 Min. nach dem ersten Testsatz. */
  const sls = CONFIG.SLS;
  const slsTasten = [sls.TASTE_FALSCH, sls.TASTE_RICHTIG];
  const slsFix = (aufgabe) => ({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: '<p class="ws-wort">+</p>',
    choices: "NO_KEYS",
    trial_duration: sls.FIXATION_MS,
    data: { aufgabe: aufgabe + "_fixation" },
  });
  const slsSatz = (s, k, uebung) => ({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: `<p class="sls-satz">${s.satz}</p><p id="sls-hinweis" class="sls-hinweis"></p>${TEXTE.sls_tasten()}`,
    choices: slsTasten,
    data: { aufgabe: uebung ? "sls_uebung" : "sls", item: k + 1, korrekt_loesung: s.korrekt ? "richtig" : "falsch" },
    on_load: uebung ? () => {
      const timer = setTimeout(() => {
        const h = document.getElementById("sls-hinweis");
        if (h) h.textContent = "Bitte schneller antworten!";
      }, sls.HINWEIS_MS);
      slsHinweisTimer = timer;
    } : undefined,
    on_finish: (d) => {
      clearTimeout(slsHinweisTimer);
      d.antwort = d.response === sls.TASTE_RICHTIG ? "richtig" : "falsch";
      d.richtig = d.antwort === d.korrekt_loesung;
      if (!uebung) {
        slsLesezeit += d.rt;
        d.lesezeit_kumuliert_ms = slsLesezeit;
        d.im_score_fenster = slsLesezeit <= sls.SCORE_FENSTER_S * 1000;
      }
    },
  });
  let slsHinweisTimer = null;
  let slsLesezeit = 0;
  let slsTestStart = null;

  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: TEXTE.sls_instruktion,
    choices: [" "],
    data: { aufgabe: "sls_intro" },
  });
  SLS.uebung.forEach((s, k) => {
    timeline.push(slsFix("sls_uebung"));
    timeline.push(slsSatz(s, k, true));
    timeline.push({
      type: jsPsychHtmlKeyboardResponse,
      stimulus: () => {
        const r = jsPsych.data.get().filter({ aufgabe: "sls_uebung" }).last(1).values()[0];
        return r && r.richtig
          ? '<p class="sls-feedback gut">Richtig!</p>'
          : `<p class="sls-feedback schlecht">Leider falsch. Dieser Satz ist ${s.korrekt ? "richtig" : "falsch"}.</p>`;
      },
      choices: "NO_KEYS",
      trial_duration: sls.FEEDBACK_MS,
      data: { aufgabe: "sls_uebung_feedback" },
    });
  });
  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: TEXTE.sls_start,
    choices: [" "],
    data: { aufgabe: "sls_start" },
    on_finish: () => { slsTestStart = performance.now(); },
  });
  SLS.test.forEach((s, k) => {
    timeline.push({
      timeline: [slsFix("sls"), slsSatz(s, k, false)],
      conditional_function: () => performance.now() - slsTestStart < sls.MAX_DAUER_MIN * 60000,
    });
  });
  timeline.push({
    type: jsPsychCallFunction,
    func: () => {
      const t = jsPsych.data.get().filter({ aufgabe: "sls" }).values();
      return {
        sls_score: t.filter((d) => d.im_score_fenster && d.richtig).length,
        sls_falsch_im_fenster: t.filter((d) => d.im_score_fenster && !d.richtig).length,
        sls_bearbeitet: t.length,
      };
    },
    data: { aufgabe: "sls_auswertung", sls_quelle: SLS.quelle },
    on_finish: (d) => Object.assign(d, d.value),
  });

  /* 6. Word Span Task */
  const ws = CONFIG.WORDSPAN;
  const pool = mischen(TEXTE.wortpool);
  let poolIndex = 0;
  const naechsteListe = (n) => { const l = pool.slice(poolIndex, poolIndex + n); poolIndex += n; return l; };

  timeline.push({
    type: jsPsychHtmlButtonResponse,
    stimulus: `<div class="textseite">
        <h2>Gedächtnisaufgabe</h2>
        <p>Sie sehen gleich nacheinander einzelne Wörter. Merken Sie sich die Wörter in der richtigen Reihenfolge.</p>
        <p>Danach tippen Sie die Wörter in dieser Reihenfolge ein, getrennt durch Leerzeichen. Die Listen werden
        nach und nach länger. Wenn Sie ein Wort nicht mehr wissen, lassen Sie es aus.</p>
        <p>Zuerst folgt ein Übungsdurchgang.</p>
      </div>`,
    choices: ["Übung starten"],
    data: { aufgabe: "wordspan_intro" },
  });

  const wsDurchgang = (liste, uebung, nr) => {
    const t = [{
      type: jsPsychHtmlKeyboardResponse,
      stimulus: '<p class="ws-wort">+</p>',
      choices: "NO_KEYS",
      trial_duration: 800,
      data: { aufgabe: "wordspan_fixation" },
    }];
    liste.forEach((wort) => {
      t.push({
        type: jsPsychHtmlKeyboardResponse, stimulus: `<p class="ws-wort">${wort}</p>`,
        choices: "NO_KEYS", trial_duration: ws.WORT_MS, data: { aufgabe: "wordspan_wort" },
      });
      t.push({
        type: jsPsychHtmlKeyboardResponse, stimulus: "", choices: "NO_KEYS",
        trial_duration: ws.PAUSE_MS, data: { aufgabe: "wordspan_pause" },
      });
    });
    t.push({
      type: jsPsychSurveyHtmlForm,
      html: `<p>Bitte geben Sie die Wörter in der richtigen Reihenfolge ein:</p>
             <p><input type="text" name="antwort" size="60" autocomplete="off" autocorrect="off" spellcheck="false"></p>`,
      autofocus: "antwort",
      button_label: "Weiter",
      data: { aufgabe: "wordspan", uebung: uebung, durchgang: nr, listenlaenge: liste.length, liste: liste.join(" ") },
      on_finish: (d) => {
        const eingabe = (d.response.antwort || "").split(/\s+/).map(normalisieren).filter(Boolean);
        d.richtig_in_position = liste.filter((w, k) => normalisieren(w) === eingabe[k]).length;
        d.alles_richtig = d.richtig_in_position === liste.length && eingabe.length === liste.length;
      },
    });
    return { timeline: t };
  };

  timeline.push(wsDurchgang(naechsteListe(2), true, 0));
  timeline.push({
    type: jsPsychHtmlButtonResponse,
    stimulus: '<div class="textseite"><p>Die Übung ist beendet. Jetzt beginnt die eigentliche Aufgabe.</p></div>',
    choices: ["Start"],
    data: { aufgabe: "wordspan_start" },
  });
  // Abbruchregel: Sind alle Durchgänge einer Listenlänge falsch, endet die Aufgabe.
  let nr = 1;
  let abgebrochen = false;
  ws.LISTENLAENGEN.forEach((laenge, li) => {
    const vorherige = li > 0 ? ws.LISTENLAENGEN[li - 1] : null;
    for (let r = 0; r < ws.DURCHGAENGE_PRO_LAENGE; r++) {
      timeline.push({
        ...wsDurchgang(naechsteListe(laenge), false, nr++),
        conditional_function: () => {
          if (!abgebrochen && r === 0 && vorherige !== null && ws.ABBRUCHREGEL) {
            const vorher = jsPsych.data.get().filter({ aufgabe: "wordspan", uebung: false, listenlaenge: vorherige }).values();
            if (vorher.length > 0 && vorher.every((d) => !d.alles_richtig)) abgebrochen = true;
          }
          return !abgebrochen;
        },
      });
    }
  });

  /* 6b. Offene Frage */
  timeline.push({
    type: jsPsychSurveyHtmlForm,
    html: TEXTE.kommentar,
    button_label: "Weiter",
    data: { aufgabe: "kommentar" },
    on_finish: (d) => { d.kommentar = (d.response.kommentar || "").trim(); },
  });

  /* 7. Daten speichern und Abschluss */
  if (!TESTMODUS && AUF_JATOS) {
    // JATOS: Daten als CSV übermitteln und Studie als abgeschlossen markieren
    timeline.push({
      type: jsPsychCallFunction,
      async: true,
      func: (fertig) => {
        jatos.submitResultData(jsPsych.data.get().csv())
          .then(() => jatos.endStudyAjax(true))
          .catch((e) => console.error("Speichern in JATOS fehlgeschlagen:", e))
          .finally(() => fertig());
      },
      data: { aufgabe: "speichern" },
    });
  } else if (!TESTMODUS) {
    timeline.push({
      type: jsPsychPipe,
      action: "save",
      experiment_id: CONFIG.DATAPIPE_ID,
      filename: `${teilnahmeId}.csv`,
      data_string: () => jsPsych.data.get().csv(),
    });
  }

  window.datenHerunterladen = () => jsPsych.data.get().localSave("csv", `test_${teilnahmeId}.csv`);
  timeline.push({
    type: jsPsychHtmlKeyboardResponse,
    stimulus: () => TEXTE.abschluss() + (TESTMODUS
      ? `<p class="testbox">TESTMODUS: Die Daten wurden nicht online gespeichert.<br>
         <button class="jspsych-btn" onclick="datenHerunterladen()">Testdaten als CSV herunterladen</button></p>`
      : ""),
    choices: "NO_KEYS",
    data: { aufgabe: "abschluss" },
  });

  return timeline;
}

/* ---------------- Start ---------------- */

async function studieStarten() {
  modusBestimmen();
  const jsPsych = initJsPsych({
    show_progress_bar: true,
    auto_update_progress_bar: true,
    message_progress_bar: "Fortschritt",
    on_trial_start: () => window.scrollTo(0, 0),
  });

  const teilnahmeId = zufallsId();
  const { gruppe, quelle } = await gruppeBestimmen();

  jsPsych.data.addProperties({
    teilnahme_id: teilnahmeId,
    gruppe: gruppe,
    gruppe_quelle: quelle,
    spiele_reihenfolge: CONFIG.SPIELE.join("-"),
    testmodus: TESTMODUS,
    debug: DEBUG,
    plattform: AUF_JATOS ? "jatos" : (CONFIG.DATAPIPE_ID ? "datapipe" : "test"),
    studien_version: STUDIEN_VERSION,
  });

  if (TESTMODUS || DEBUG) {
    const teile = [TESTMODUS ? "TESTMODUS" : "DEBUG", `Gruppe ${gruppe}`];
    if (MIN_LESEZEIT_MS === 0) teile.push("ohne Mindestlesezeit");
    teile.push(TESTMODUS ? "Daten werden nicht gespeichert" : "Daten werden gespeichert (debug = true)");
    document.body.insertAdjacentHTML("afterbegin", `<div class="testbanner">${teile.join(" · ")}</div>`);
  }

  jsPsych.run(ablaufErstellen(jsPsych, gruppe, teilnahmeId));
}

if (typeof window !== "undefined" && !window.__KEIN_AUTOSTART__) {
  if (AUF_JATOS) jatos.onLoad(studieStarten);
  else window.addEventListener("load", studieStarten);
}

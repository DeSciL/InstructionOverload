/* =====================================================================
   SLS-Berlin – BEISPIELSÄTZE (nur Platzhalter, damit der Ablauf testbar ist)

   Die Originalsätze (10 Übungssätze, 77 Testsätze) stammen von Lüdtke et al.
   (2019) und werden von den Autorinnen passwortgeschützt abgegeben
   (Kontakt: jana.luedtke@fu-berlin.de). Sie gehören deshalb NICHT in dieses
   öffentliche Repository.

   So kommen die Originalsätze in die Studie:
   1. Diese Datei kopieren und als  js/sls_saetze.js  speichern.
   2. Dort die Sätze in der Originalreihenfolge eintragen
      (korrekt: true = sinnvoller/wahrer Satz, false = sinnloser/falscher Satz).
   3. js/sls_saetze.js nur auf JATOS hochladen. Die Datei ist in .gitignore
      eingetragen und wird nicht auf GitHub veröffentlicht.
   Gibt es js/sls_saetze.js, ersetzt sie automatisch diese Beispielsätze.
   ===================================================================== */

var SLS = {
  quelle: "beispiel",
  uebung: [
    { satz: "[[Beispiel]] Ein Apfel ist eine Frucht.", korrekt: true },
    { satz: "[[Beispiel]] Fische leben auf Bäumen.", korrekt: false },
    { satz: "[[Beispiel]] Mit einem Schlüssel kann man eine Tür öffnen.", korrekt: true },
  ],
  test: [
    { satz: "[[Beispiel]] Im Winter ist es meistens kälter als im Sommer.", korrekt: true },
    { satz: "[[Beispiel]] Ein Stuhl kann fliegen.", korrekt: false },
    { satz: "[[Beispiel]] Schnee ist meistens schwarz.", korrekt: false },
    { satz: "[[Beispiel]] Brot wird beim Bäcker verkauft.", korrekt: true },
    { satz: "[[Beispiel]] Eine Woche hat zwölf Tage.", korrekt: false },
    { satz: "[[Beispiel]] Wer friert, zieht gerne eine warme Jacke an.", korrekt: true },
  ],
};

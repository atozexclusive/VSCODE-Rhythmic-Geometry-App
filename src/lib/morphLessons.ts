/** Documented groupings use simplified fixed-anchor studies, not full transcriptions.
 * Primary source: Matt Garstka, Music → Victoria “Kepler” (2019):
 * https://matt-garstka.myshopify.com/pages/music
 * Practice tempi, repetitions and all non-Kepler sequences are original teaching arrangements.
 */
export const MORPH_LESSONS = [
 {id:'kepler-11-15',name:'Kepler · 11 ↔ 15',bpm:80,groups:[[3,3,3,2],[4,4,4,3]],order:[0,1,0,1],repeats:[4,4,2,2],description:'Victoria / Matt Garstka · 3–3–3–2 ↔ 4–4–4–3. Fixed-anchor study; practice tempo.'},
 {id:'kepler-31-22',name:'Kepler · 31 ↔ 22',bpm:90,groups:[[4,3,4,3,3,4,3,4,3],[3,2,3,2,2,3,2,3,2]],order:[0,1,0,1],repeats:[4,4,2,2],description:'Victoria / Matt Garstka · nine groups contract from 31 to 22. Simplified accent-pattern study.'},
 {id:'eight-eleven',name:'Eight ↔ eleven',bpm:90,groups:[[3,3,2],[4,4,3]],order:[0,1,0,1],repeats:[4,4,2,2],description:'3–3–2 ↔ 4–4–3. Your requested eight-to-eleven practice pattern; fixed accents.'},
 {id:'first-expansion',name:'First expansion · 7–10–13',bpm:90,groups:[[2,2,3],[3,3,4],[4,4,5]],order:[0,1,2,1],repeats:[2,2,2,2],description:'Original exercise · add one subdivision per group, then return. Hear the anchors stay put.'},
 {id:'one-at-time',name:'One group at a time',bpm:90,groups:[[3,3,2],[4,3,2],[4,4,2],[4,4,3]],order:[0,1,2,3,2,1],repeats:[2,2,2,2,2,2],description:'Original exercise · 3–3–2 grows into 4–4–3 one group at a time.'},
 {id:'density-swap',name:'Density exchange',bpm:100,groups:[[2,3,4],[4,3,2],[3,3,3]],order:[0,1,2,1],repeats:[2,2,4,2],description:'Original experiment · three nine-note blocks redistribute density inside fixed accent spans.'},
 {id:'five-four-three',name:'Five · four · three',bpm:80,groups:[[5,5,5],[4,4,4],[3,3,3]],order:[0,1,2,1],repeats:[2,2,2,2],description:'Original exercise · 15 → 12 → 9 notes over the same three accent intervals.'},
 {id:'uneven-cells',name:'Uneven cells · A B B A',bpm:95,groups:[[2,2,3,2],[3,4,2,3]],order:[0,1,0],repeats:[1,2,1],description:'Original experiment · a nine-note block meets a twelve-note block. A once, B twice, A once.'},
] as const;

// Watch section ke videos yahan jodo. Har video ki ek line.
//
// YouTube video:
//   { id:"YOUTUBE_ID", title:"Naam" },
//
// Apni upload ki hui video file (sirf wahi jiske rights aapke paas hon):
//   { file:"naam.mp4", poster:"naam.jpg", title:"Naam" },

const VIDEOS = [
];
<!-- ZOM 100 SMALL ANIME CARD -->
<div class="zom-card">
  <img src="zom100-poster.jpg" alt="Zom 100">
  <div class="zom-info">
    <b>Zom 100: Bucket List of the Dead</b>
    <small>Season 1 • 12 Episodes</small>
    <button onclick="zomPopupOpen()">VIEW SEASON →</button>
  </div>
</div>

<!-- SMALL POPUP -->
<div id="zomPopup" class="zom-overlay" hidden>
  <div class="zom-modal">
    <button class="zom-close" onclick="zomPopupClose()">✕</button>

    <h3>ZOM 100 – Season 1</h3>

    <div id="zomEpisodeGrid"></div>

    <div class="zom-controls">
      <button onclick="zomChange(-1)">❮</button>
      <b id="zomEpisodeName">Episode 1</b>
      <button onclick="zomChange(1)">❯</button>
    </div>

    <div id="zomVideoBox">
      <p>अपना Episode चुनें</p>
    </div>
  </div>
</div>

<style>
.zom-card {
  display:flex;
  align-items:center;
  gap:12px;
  padding:10px;
  margin:12px 0;
  background:#211632;
  border:1px solid #75416e;
  border-radius:13px;
  color:white;
}
.zom-card img {
  width:85px;
  height:110px;
  object-fit:cover;
  border-radius:9px;
}
.zom-info {flex:1;min-width:0}
.zom-info b {display:block;font-size:14px}
.zom-info small {
  display:block;
  color:#c3b5d2;
  margin:7px 0;
}
.zom-info button {
  background:#e72b9d;
  color:white;
  border:0;
  border-radius:8px;
  padding:9px 12px;
  font-weight:bold;
}
.zom-overlay {
  position:fixed;
  inset:0;
  z-index:9999;
  background:#000d;
  display:flex;
  align-items:center;
  justify-content:center;
  padding:12px;
}
.zom-overlay[hidden] {display:none}
.zom-modal {
  width:100%;
  max-width:430px;
  max-height:85vh;
  overflow:auto;
  position:relative;
  background:#190e25;
  color:white;
  border:1px solid #a23a8b;
  border-radius:16px;
  padding:16px;
}
.zom-close {
  float:right;
  background:#42213f;
  color:white;
  border:0;
  padding:8px 11px;
  border-radius:8px;
}
.zom-modal h3 {color:#ff55b9}
#zomEpisodeGrid {
  display:grid;
  grid-template-columns:repeat(4,1fr);
  gap:7px;
  margin:15px 0;
}
#zomEpisodeGrid button,
.zom-controls button {
  background:#382044;
  border:1px solid #75416e;
  color:white;
  border-radius:8px;
  padding:10px 3px;
}
#zomEpisodeGrid button.active {
  background:#e72b9d;
}
.zom-controls {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:8px;
  margin:12px 0;
}
#zomVideoBox {
  background:#08050d;
  border-radius:10px;
  padding:8px;
  min-height:65px;
  text-align:center;
}
#zomVideoBox iframe {
  width:100%;
  aspect-ratio:16/9;
  border:0;
  border-radius:8px;
}
</style>

<script>
const zomVideoIDs = [
 "gAGS6W_nRks",
 "INRAtWPhdvM",
 "R2-Zl1dNj4A",
 "J_On-xhgfIs",
 "jUaLAQ5urjg",
 "PDs4lMd79Ik",
 "DCLQw2Mgbp0",
 "tOVJoXZy6b4",
 "wV6w9xERrYg",
 "-sI5BAsTeFk",
 "0rZu6hu0Sp8",
 "CD91PYi4puw"
];

let zomCurrent = 0;

function zomPopupOpen() {
  document.getElementById("zomPopup").hidden = false;
}

function zomPopupClose() {
  document.getElementById("zomPopup").hidden = true;
  document.getElementById("zomVideoBox").replaceChildren();
}

const zomGrid = document.getElementById("zomEpisodeGrid");

zomVideoIDs.forEach((id,i) => {
  const btn = document.createElement("button");
  btn.textContent = "EP " + (i+1);
  btn.onclick = () => zomPlay(i);
  zomGrid.appendChild(btn);
});

function zomPlay(i) {
  zomCurrent = (i+12)%12;

  document.getElementById("zomEpisodeName").textContent =
    "Episode " + (zomCurrent+1);

  document.querySelectorAll("#zomEpisodeGrid button")
    .forEach((b,n) => b.classList.toggle("active",n===zomCurrent));

  const box = document.getElementById("zomVideoBox");
  box.replaceChildren();

  const note = document.createElement("p");
  note.textContent = "अगर इस वीडियो की embedding की अनुमति है, तो नीचे प्लेयर खुलेगा।";
  box.appendChild(note);

  const frame = document.createElement("iframe");
  frame.src = "https://www.youtube.com/embed/" +
    encodeURIComponent(zomVideoIDs[zomCurrent]);
  frame.title = "Zom 100 Episode " + (zomCurrent+1);
  frame.allowFullscreen = true;
  frame.allow = "encrypted-media; picture-in-picture";
  box.appendChild(frame);
}

function zomChange(direction) {
  zomPlay(zomCurrent+direction);
}
</script>

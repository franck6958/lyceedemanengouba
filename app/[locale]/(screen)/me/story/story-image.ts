export type StoryImage = {
  name: string;
  term: string;
  school: string;
  average: string;
  mention: string | null;
  /** Up to three lines of good news. */
  lines: string[];
  footer: string;
};

const W = 1080;
const H = 1920;

/** Draws the picture a family may share: first name and good news only, neither
 *  the photo, the full name nor the rank. Made on the phone, sent nowhere. */
export async function drawStoryImage(image: StoryImage): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) return null;
  await document.fonts.ready;
  const family = getComputedStyle(document.body).fontFamily;
  const font = (size: number, weight = 700) => {
    c.font = `${weight} ${size}px ${family}`;
  };

  const ground = c.createLinearGradient(0, 0, W, H);
  ground.addColorStop(0, "#23185a");
  ground.addColorStop(0.5, "#34248a");
  ground.addColorStop(1, "#0f7c8f");
  c.fillStyle = ground;
  c.fillRect(0, 0, W, H);
  for (const [x, y, r, color] of [
    [60, 120, 620, "rgba(169,120,250,0.45)"],
    [W, H - 100, 760, "rgba(34,211,238,0.4)"],
  ] as const) {
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
  }

  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  /** Centred text, on as many lines as it takes. Returns where it ends. */
  const write = (text: string, y: number, size: number, max = W - 160) => {
    const lines: string[] = [];
    for (const word of text.split(" ")) {
      const line = lines.at(-1);
      if (line && c.measureText(`${line} ${word}`).width <= max) {
        lines[lines.length - 1] = `${line} ${word}`;
      } else lines.push(word);
    }
    lines.forEach((line, i) => c.fillText(line, W / 2, y + i * size * 1.2, max));
    return y + (lines.length - 1) * size * 1.2;
  };

  c.fillStyle = "rgba(255,255,255,0.8)";
  font(38, 600);
  write(image.school, 190, 38);
  c.fillStyle = "#ffffff";
  font(78);
  const named = write(image.name, 320, 78);
  c.fillStyle = "rgba(255,255,255,0.85)";
  font(50, 600);
  write(image.term, named + 84, 50);

  const y = 860;
  c.lineWidth = 34;
  c.strokeStyle = "rgba(255,255,255,0.2)";
  c.beginPath();
  c.arc(W / 2, y, 260, 0, 2 * Math.PI);
  c.stroke();
  c.strokeStyle = "#ffffff";
  c.lineCap = "round";
  c.beginPath();
  c.arc(
    W / 2,
    y,
    260,
    -Math.PI / 2,
    -Math.PI / 2 + (Number(image.average.replace(",", ".")) / 20) * 2 * Math.PI
  );
  c.stroke();
  c.fillStyle = "#ffffff";
  font(150);
  c.fillText(image.average, W / 2, y + 40);
  c.fillStyle = "rgba(255,255,255,0.8)";
  font(48, 600);
  c.fillText("/ 20", W / 2, y + 120);
  if (image.mention) {
    c.fillStyle = "#ffffff";
    font(64);
    c.fillText(image.mention, W / 2, 1240);
  }

  let at = 1380;
  for (const line of image.lines) {
    c.fillStyle = "#ffffff";
    font(46, 600);
    at = write(line, at, 46) + 84;
  }
  c.fillStyle = "rgba(255,255,255,0.75)";
  font(34, 500);
  write(image.footer, H - 110, 34);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

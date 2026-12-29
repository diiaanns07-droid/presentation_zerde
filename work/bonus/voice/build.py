"""Build the 180-second Отдел находок voice cues locally, using Piper and FFmpeg."""
import base64
import json
import os
from pathlib import Path
import sys

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
os.chdir(ROOT)
sys.path.insert(0, str(ROOT / "work"))
import speak as speech

# Reuse the local model and mastering code. Cache only this game's material here.
CACHE = HERE / "cache"
CACHE.mkdir(exist_ok=True)
speech.CACHE = CACHE
speech.VOICE = {"air": (1.075, .56, .59)}
speech.SOUNDS = dict(speech.SOUNDS) | {
    "manxˈɛtʲtʲin": "manxˈɛtɛn",
    "ʃtotˈo": "ʃtˈotʌ",
    "pʌmnʲˈitʲi": "pˈomnʲitʲi",
}

INTRO = [
    (.25, "У нас открылся отдел находок!"),
    (3, "Запомните фотографию."),
    (5.4, "После хлопушки найдите одну новую деталь."),
    (9.15, "Покажите, где она. За точный ответ один балл!"),
]

# Each group starts at its own marker. The original photograph is shown for
# five seconds. The answer and its punchline fit inside the last seven seconds.
ROUNDS = [
    ("P12", "Ужин в Алматы", 22,
     [(.4, "Ужин в Алматы. Запоминаем!")],
     [(4.4, "Присмотритесь к переднему плану.")],
     [(.2, "На стуле пингвин в бабочке!"),
      (3.1, "«Кому лёд? Я с родины привёз!»")]),
    ("P02", "Манхэттен", 25,
     [(.5, "Нью-Йорк. Манхэттен как на ладони!")],
     [(6.0, "Я бы посмотрела чуть повыше.")],
     [(.2, "В небе красный биплан!"),
      (2.75, "Одной рукой ловят такси. Двумя — самолёт!")]),
    ("P08", "Сакура в Японии", 29,
     [(.45, "Весна в Японии. Цветёт сакура.")],
     [(6.5, "Какой у этого дерева интересный урожай!"),
      (13, "Нашли? Покажите соседям!")],
     [(.2, "На ветке — суши с лососем!"),
      (3.3, "А палочки, видимо, ещё растут.")]),
    ("P29", "Новогодний вечер", 34,
     [(.55, "Сколько знакомых лиц! А теперь внимание.")],
     [(8.2, "Кажется, слева что-то блеснуло."),
      (16.8, "Помните, как нарядили ёлку?")],
     [(.2, "На ёлке зеркальный диско-шар!"),
      (2.85, "Так вот что такое хоровод. Дискотека по кругу!")]),
    ("P32", "Общий снимок", 40,
     [(.5, "Последний кадр. Запомните даже мелочи.")],
     [(8.7, "Я сама эту крошку чуть не проглядела."),
      (17.0, "Теперь поищите справа."),
      (23.3, "Там, где много зелени.")],
     [(.2, "Жёлтая уточка! Справа, в горшке!"),
      (3.55, "Цветок поливают, а купается она!")]),
]

OUTRO = [
    (.3, "Сколько баллов из пяти? Покажите на пальцах!"),
    (5.3, "Пять баллов? Вы начальники отдела находок!"),
    (9.45, "Все остальные — заместители."),
    (12.25, "Коллеги, а мой телефон никто не видел?"),
]


def timeline():
    groups = [("Как играть", 0, 14, INTRO)]
    start = 14
    for i, (photo, title, length, original, search, answer) in enumerate(ROUNDS, 1):
        change, reveal, end = start + 5, start + length - 7, start + length
        groups.extend([
            (f"{i}. {title} · {photo}", start, change, original),
            ("Поиск", change, reveal, search),
            ("Ответ", reveal, end, answer),
        ])
        start = end
    assert start == 164
    groups.append(("Финал", start, 180, OUTRO))
    assert [a for name, a, _, _ in groups if name == "Ответ"] == [29, 54, 83, 117, 157]
    return groups


def clock(seconds):
    return f"{int(seconds // 60):02d}:{seconds % 60:05.2f}".replace(".", ",")


def build():
    voice = speech.load("irina")
    assert voice.config.sample_rate == speech.RATE
    cues, meter = [], []
    doc = ["# Отдел находок", "", "Ирина · 03:00 · пять раундов", "",
           "| Отметка | Этап | Реплика |", "|---|---|---|"]
    for num, (title, start, stop, lines) in enumerate(timeline()):
        for i, (offset, text) in enumerate(lines):
            at = round(start + offset, 2)
            end = round(start + lines[i + 1][0], 2) if i + 1 < len(lines) else stop
            assert start <= at < end <= stop
            path = speech.synth(voice, "air", text)
            # Keep leading edges clean for the clapper and the reveal stings.
            slot = round(end - at - .12, 3)
            item = speech.master(("air", 200 + num, at, slot, text, path, []))
            assert at + item["dur"] < end and item["peak"] < .98
            src = "data:audio/mpeg;base64," + base64.b64encode(
                (CACHE / item["file"]).read_bytes()).decode("ascii")
            cues.append(dict(at=at, text=text, dur=item["dur"], src=src))
            meter.append(item)
            doc.append(f"| {clock(at)} | {title} | {text} |")
            print(f'{at:6.2f}  {item["dur"]:5.2f}s  ×{item["rate"]:.3f}  '
                  f'{item["lufs"]:6.2f} LUFS  {text}', flush=True)
    assert all(a["at"] + a["dur"] < b["at"] for a, b in zip(cues, cues[1:]))
    doc.extend(["| 03:00,00 | Конец | |", ""])
    (CACHE / "meter.json").write_text(json.dumps(meter, ensure_ascii=False, indent=2), encoding="utf-8")
    (HERE / "script.md").write_text("\n".join(doc), encoding="utf-8")
    temp = CACHE / "voice.tmp"
    temp.write_text(json.dumps(cues, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    temp.replace(HERE / "voice.json")
    print(f'{len(cues)} cues, {sum(r["dur"] for r in cues):.2f}s of speech in 180s')


if __name__ == "__main__":
    build()
    # The Windows eSpeak DLL can hang while unloading after all exports finish.
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)

# Как добавить новые примеры работ на сайт

1. Положите аудиофайлы в эту папку (`audio/works/`).
   Рекомендуемый формат: MP3 320 kbps (легко грузится и укладывается в лимит Cloudflare Pages 25 МБ на файл).
   Короткие WAV-файлы до 25 МБ тоже поддерживаются.

   Конвертация WAV -> MP3 320 kbps одной командой в PowerShell:
   ffmpeg -i "track.wav" -codec:a libmp3lame -b:a 320k "audio/works/track.mp3"

2. Добавьте запись в `audio/works/works.json`:
   {
     "id": "my-track-1",
     "title": "Название трека",
     "artist": "Имя артиста",
     "category": "trap",          // mix | trap | beat | vocal
     "categoryLabel": "Трэп / Рэп",
     "bpm": "142 BPM",
     "tags": ["Сведение", "Мастеринг"],
     "src": "audio/works/track.mp3"
   }

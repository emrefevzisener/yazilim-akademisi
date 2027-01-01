# Yazılım Akademim

Tek üyelikli eğitim sitesi. Videolar ve ders dosyaları Google Drive'daki **Yazılım Akademi** klasöründe durur; site onları yalnız giriş yapmış üyeye gösterir. İlerleme kayıtları PostgreSQL'dedir ve cihazlar arasında canlı eşitlenir.

## Nasıl çalışır?
- Klasöre ya da Backend, Database, Frontend, Mobile alt klasörlerinden birine `a2-1.mp4` ve `a2-1.json` birlikte konunca ders en geç 3 dakika içinde siteye gelir. Yeni sürüm yayınlamak gerekmez.
- Büyük video, kalitesi bozulmadan bayt parçalarına bölünebilir: `a2-4.mp4.p1-2` ve `a2-4.mp4.p2-2` (parça numarası, toplam parça; en çok 9). Parçaların hepsi gelince site onları tek video olarak oynatır; aynı dersin `a2-4.mp4` dosyası da varsa parçalı olan kullanılır.
- Üyelik formu yoktur. İlk açılışta sunucu günlüğüne (Render > Logs) tek kullanımlık bir kurulum bağlantısı yazılır.
- Şifre unutulursa Render'da `SIFRE_SIFIRLA` değişkenine `evet` yaz, site yeniden başlayınca günlükteki bağlantıyı aç, sonra değişkeni sil.

## Uygulama olarak yükleme
Site; Android, Windows, Mac ve iPhone'a uygulama olarak yüklenir (PWA). Ayrı EXE ya da APK dosyası gerekmez, güncellemeler kendiliğinden gelir. İndirilen dersler internetsiz açılır, o sırada yapılan ilerleme bağlantı gelince eşitlenir. Çıkış yapınca cihazdaki dersler silinir. Kabuk: `sayfa/sw.js`.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `src/sunucu.js` | Adresler ve güvenlik başlıkları |
| `src/uyelik.js` | Giriş, iki adımlı kod, oturumlar, deneme sınırı |
| `src/drive.js` | Drive klasörünü okur, videoyu aktarır |
| `src/kayit.js` | İlerleme kaydı ve canlı eşitleme |
| `src/yapay.js` | Yapay zekâ bağlantısı |
| `varlik/`, `acik/`, `sayfa/` | Tarayıcı tarafı |

## Sınama
`DATABASE_URL=postgres://... npm test` (boş bir deneme veritabanı ister, içindekileri siler)

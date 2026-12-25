Шаги из Samsung Health больше не требуют отдельного AAR.

Samsung Health пишет шаги в Health Connect, а модуль читает оттуда только шаги через `androidx.health.connect:connect-client`. Файл `samsung-health-data-api.aar` в сборку не кладётся.

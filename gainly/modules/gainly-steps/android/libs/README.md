# Samsung Health Data SDK

Сюда кладётся файл **samsung-health-data-api.aar** из пакета «Samsung Health Data SDK»
(https://developer.samsung.com/health/data, раздел Download; нужен аккаунт Samsung и принятие лицензии).

Пока файла нет, приложение собирается с заглушкой: Samsung Health в приложении показывает
«в сборку не добавлен Samsung Health Data SDK», а шаги берутся из шагомера телефона.

Если AAR в пакете называется иначе (например, health-data-api-1.1.0.aar), переименуй его в samsung-health-data-api.aar
или поправь имя в modules/gainly-steps/android/build.gradle.

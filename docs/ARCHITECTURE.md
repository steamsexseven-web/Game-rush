# Архитектура

```
src/
  core/        Game (оркестратор и машина состояний), EventBus, constants (тюнинг, PRNG)
  engine/      RenderSystem (рендер, свет, PMREM-отражения, bloom, профили), GeoBuilder (слияние геометрии по слоям),
               InstancePool (InstancedAsset), Materials (общие материалы + канвас-текстуры), Quality
  player/      SlimeModel (деформация, лицо), PlayerController (полосы/прыжок/подкат/крыши), Accessories
  enemies/     TurboPigModel (риг + клипы), ChaseSystem (дистанция, события ярости)
  animations/  PoseBlender (кросс-фейд, приоритеты, one-shot/loop)
  environment/ CityManager (сегменты, пулы), BuildingFactory, Props, District
  world/       TrackGenerator (паттерны + валидатор), WorldContent (препятствия, машины, монеты, бонусы, коллайдеры)
  traffic/     VehicleFactory     obstacles/ ObstacleFactory     powerups/ PowerUps
  effects/     SlimeFX (капли, декали с затуханием, искры — фиксированные пулы)
  camera/      CameraRig          audio/ AudioManager          input/ InputManager
  ui/          UI (DOM-оверлей)   save/ SaveManager            missions/ progression/ shop/ performance/
```

Состояния: `loading → menu → playing ⇄ paused → dying → gameover → (playing | menu)`.

Принципы: каждое повторяющееся тело — InstancedMesh; нет аллокаций в горячем цикле; генерация детерминирована по сиду; логика (генератор, сохранения, миссии, физика игрока) не зависит от рендера и покрыта тестами.

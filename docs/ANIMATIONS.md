# Анимации

## Слизень (повершинная деформация + лицо)
idle, run, jumpStart → jumpLoop (авто), land, slide, hit, recover, victory, excited, angry, scared, board, fly.
Параметры (stretch, spread, lean, wobble, bounce, flat) плавно затухают к цели состояния; удары добавляют «пинок» желейной волны. Лицо: моргание, веки, брови, зрачки следят за целью, открытый рот с языком.

## Турбо-Свин (суставной риг, PoseBlender)
idle, run, fastRun, jump, heavyLanding, angry, roar, stumble, catch, recovery, celebrate.
Кросс-фейд с smoothstep-весом, приоритеты (one-shot с высоким приоритетом нельзя прервать низким), вторичное движение живота (пружина от ускорения таза), шаги вызывают звук и тряску камеры, глаза светятся при рыке.

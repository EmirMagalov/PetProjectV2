from tortoise import fields, models

STREAK_REWARDS = {
    1: {"coins": 50, "exp": 30},
    2: {"coins": 80, "exp": 45},
    3: {"coins": 120, "exp": 60},
    4: {"coins": 180, "exp": 80},
    5: {"coins": 250, "exp": 110},
    6: {"coins": 350, "exp": 150},
    7: {"coins": 600, "exp": 250},
}


def get_streak_reward(streak_day: int) -> dict:
    day = ((max(1, streak_day) - 1) % len(STREAK_REWARDS)) + 1
    return STREAK_REWARDS[day]

TASKS_CONFIG = {
    "feed": {"target": 5, "reward": 50, "exp": 40},
    "wash": {"target": 2, "reward": 30, "exp": 30},
    "click": {"target": 500, "reward": 100, "exp": 50},
    "serum": {"target": 2, "reward": 100, "exp": 80},
}


def get_fresh_daily_tasks():
    """Возвращает чистый словарь ежедневных заданий с нулевым прогрессом."""
    return {k: {"progress": 0, "claimed": False} for k in TASKS_CONFIG.keys()}


class Pet(models.Model):
    """Модель питомца, хранящая его характеристики, состояние и игровой прогресс."""

    # ==========================================
    # 1. ОСНОВНАЯ ИНФОРМАЦИЯ И ИДЕНТИФИКАЦИЯ
    # ==========================================
    tg_id = fields.BigIntField(pk=True)  # Telegram ID пользователя (PK)
    lat = fields.FloatField(null=True, default=None)
    lon = fields.FloatField(null=True, default=None)
    name = fields.CharField(max_length=50, null=True, default=None)  # Имя питомца
    language = fields.CharField(max_length=10, default="en")

    # ==========================================
    # 2. ПРОГРЕСС И ЭКОНОМИКА
    # ==========================================
    level = fields.IntField(default=1)  # Текущий уровень питомца
    exp = fields.IntField(default=0)  # Опыт
    coins = fields.IntField(default=0)  # Монеты / Валюта
    click_counter = fields.IntField(default=0)  # Общее количество кликов

    # ==========================================
    # 3. ОСНОВНЫЕ ПОКАЗАТЕЛИ ЗДОРОВЬЯ И СОСТОЯНИЯ
    # ==========================================
    food_level = fields.FloatField(default=0.0)  # Уровень сытости (0.0 - 100.0)
    energy = fields.FloatField(default=0.0)  # Уровень энергии (0.0 - 100.0)
    fun_level = fields.FloatField(default=0.0)
    lives = fields.IntField(default=0)  # Количество оставшихся жизней
    deaths_count = fields.IntField(default=0)  # Общее количество смертей питомца

    # ==========================================
    # 4. ТЕКУЩИЕ СТАТУСЫ И СОСТОЯНИЯ (ФЛАГИ)
    # ==========================================
    sleep = fields.BooleanField(default=False)  # Спит ли питомец сейчас
    sleep_end_time = fields.FloatField(default=0.0)  # Timestamp окончания сна
    active_device_id = fields.CharField(max_length=255, null=True, default=None)
    stinky = fields.BooleanField(default=False)  # Грязный / Вонючий
    is_pooped = fields.BooleanField(default=False)  # Накакал (требуется уборка)
    sick = fields.BooleanField(default=False)  # Болен
    is_fat = fields.BooleanField(default=False)  # Толстый (переедание)
    is_drunk = fields.BooleanField(default=False)  # Пьян
    is_game_over = fields.BooleanField(default=False)
    # ==========================================
    # 5. СЧЁТЧИКИ И СТРИКИ ДЕЙСТВИЙ (МЕХАНИКИ)
    # ==========================================
    feed_count = fields.IntField(default=0)  # Счётчик кормлений (до вони/грязи)
    play_count = fields.IntField(
        default=0
    )  # Счётчик игр/кликов (для похудения/механик)
    fat_count = fields.IntField(
        default=0
    )  # Счётчик съеденных фруктов во время ожирения
    fastfood_streak = fields.IntField(default=0)  # Стрик поедания фастфуда
    addiction_streak = fields.IntField(default=0)  # Стрик зависимости
    addiction_time = fields.FloatField(default=0.0)  # Timestamp отсчёта зависимости

    # ==========================================
    # 6. ВРЕМЕННЫЕ МЕТКИ (TIMESTAMPS) И ТАЙМЕРЫ
    # ==========================================
    last_update = fields.FloatField(
        default=0.0
    )  # Timestamp последнего обновления тикера
    last_interaction = fields.FloatField(
        default=0.0
    )  # Timestamp последнего взаимодействия игрока
    last_washed_time = fields.BigIntField(default=0)  # Timestamp последнего мытья
    last_poop_cleaned_time = fields.BigIntField(
        default=0
    )  # Timestamp последней уборки какахи

    # Таймеры плохого состояния (в минутах)
    bad_stats_minutes = fields.IntField(
        default=0
    )  # Минуты в состоянии полного голода/усталости
    stinky_bad_minutes = fields.IntField(default=0)  # Минуты в грязном состоянии
    poop_bad_minutes = fields.IntField(default=0)  # Минуты не убранной какахи

    # ==========================================
    # 7. ИНВЕНТАРЬ И КАСТОМИЗАЦИЯ
    # ==========================================
    cart = fields.JSONField(default=dict)  # Корзина / Инвентарь еды и предметов

    unlocked_heads = fields.JSONField(default=list)  # Разблокированные шапки/головы
    equipped_head = fields.CharField(max_length=255, null=True)  # Надетая шапка

    unlocked_clothes = fields.JSONField(default=list)  # Разблокированные костюмы
    equipped_clothes = fields.CharField(max_length=255, null=True)  # Надетый костюм

    # ==========================================
    # 8. ФЛАГИ УВЕДОМЛЕНИЙ (ЗАЩИТА ОТ СПАМА)
    # ==========================================
    hungry_notified = fields.BooleanField(default=False)  # Уведомление о голоде
    energy_notified = fields.BooleanField(default=False)  # Уведомление о низкой энергии
    fun_notified = fields.BooleanField(default=False)
    poop_notified = fields.BooleanField(default=False)  # Уведомление о какахе
    stinky_notified = fields.BooleanField(default=False)  # Уведомление о вони
    sick_notified = fields.BooleanField(default=False)  # Уведомление о болезни
    low_lives_notified = fields.BooleanField(default=False)  # Уведомление о малой жизни
    daily_tasks_notified = fields.BooleanField(default=False)
    critical_life_notified = fields.BooleanField(
        default=False
    )  # Уведомление о критической жизни
    game_over_notified = fields.BooleanField(default=False)  # Уведомление о смерти

    # Поля для Колеса Фортуны
    last_fortune_spin = fields.IntField(default=0)  # Timestamp последнего кручения
    fortune_notified = fields.BooleanField(
        default=False
    )  # Отправлено ли уже уведомление
    paid_spin_count = fields.IntField(default=0)
    # ==========================================

    # Обучение
    tutorial_completed = fields.BooleanField(default=False)

    # Реферальная программа
    referred_by = fields.BigIntField(null=True)

    # Ежедневные задания (храним в формате JSON: {"feed": {"progress": 3, "claimed": false}, ...})
    daily_tasks = fields.JSONField(default=get_fresh_daily_tasks, null=True)  # 👈 Добавили null=True
    tasks_reset_date = fields.CharField(max_length=20, default="", null=True)

    # Стрик ежедневных входов
    login_streak = fields.IntField(default=0)
    last_streak_date = fields.CharField(max_length=20, default="", null=True)
    streak_claimed_date = fields.CharField(max_length=20, default="", null=True)

    # Прочее
    season = fields.CharField(max_length=20, default="summer")
    match3_level = fields.IntField(default=1)

    # МЕТОДЫ МОДЕЛИ
    # ==========================================
    def clean_up_stats(self) -> None:
        """Автоматически сбрасывает счетчики запущенности, если показатели в норме."""
        # Убрали грязь — сбросили таймер грязи
        if not self.is_pooped and not self.stinky:
            self.poop_bad_minutes = 0

        # Есть еда и энергия — сбросили таймер голода
        if self.food_level > 0 and self.energy > 0:
            self.bad_stats_minutes = 0

    class Meta:
        db_table = "pet"

export type Column = {name: string; type: string};
export const schema = [
  {
    "name": "БОЛЬНИЦА",
    "columns": [
      {
        "name": "К/Б",
        "type": "integer"
      },
      {
        "name": "Название",
        "type": "text"
      },
      {
        "name": "Адрес",
        "type": "text"
      },
      {
        "name": "Ч/К",
        "type": "integer"
      }
    ],
    "primaryKey": [
      "К/Б"
    ],
    "foreignKeys": []
  },
  {
    "name": "ПАЛАТА",
    "columns": [
      {
        "name": "К/Б",
        "type": "integer"
      },
      {
        "name": "Н/П",
        "type": "integer"
      },
      {
        "name": "Название",
        "type": "text"
      },
      {
        "name": "Ч/К",
        "type": "integer"
      }
    ],
    "primaryKey": [
      "К/Б",
      "Н/П"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/Б"
        ],
        "relation": "БОЛЬНИЦА"
      }
    ]
  },
  {
    "name": "ПЕРСОНАЛ",
    "columns": [
      {
        "name": "К/Б",
        "type": "integer"
      },
      {
        "name": "Н/П",
        "type": "integer"
      },
      {
        "name": "Фамилия",
        "type": "text"
      },
      {
        "name": "Смена",
        "type": "text"
      },
      {
        "name": "З/П",
        "type": "integer"
      },
      {
        "name": "Должность",
        "type": "text"
      }
    ],
    "primaryKey": [
      "К/Б",
      "Н/П",
      "Фамилия",
      "Смена"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/Б",
          "Н/П"
        ],
        "relation": "ПАЛАТА"
      }
    ]
  },
  {
    "name": "ВРАЧ",
    "columns": [
      {
        "name": "К/В",
        "type": "integer"
      },
      {
        "name": "К/Б",
        "type": "integer"
      },
      {
        "name": "Фамилия",
        "type": "text"
      },
      {
        "name": "Специальность",
        "type": "text"
      }
    ],
    "primaryKey": [
      "К/В"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/Б"
        ],
        "relation": "БОЛЬНИЦА"
      }
    ]
  },
  {
    "name": "ПАЦИЕНТ",
    "columns": [
      {
        "name": "Р/Н",
        "type": "integer"
      },
      {
        "name": "Фамилия",
        "type": "text"
      },
      {
        "name": "Адрес",
        "type": "text"
      },
      {
        "name": "Д/Р",
        "type": "date"
      },
      {
        "name": "Пол",
        "type": "text"
      },
      {
        "name": "НМП",
        "type": "text"
      }
    ],
    "primaryKey": [
      "Р/Н"
    ],
    "foreignKeys": []
  },
  {
    "name": "ДИАГНОЗ",
    "columns": [
      {
        "name": "Р/Н",
        "type": "integer"
      },
      {
        "name": "Т/Д",
        "type": "text"
      },
      {
        "name": "Осложнения",
        "type": "text"
      },
      {
        "name": "Предупреждающая информация",
        "type": "text"
      }
    ],
    "primaryKey": [
      "Р/Н",
      "Т/Д"
    ],
    "foreignKeys": [
      {
        "columns": [
          "Р/Н"
        ],
        "relation": "ПАЦИЕНТ"
      }
    ]
  },
  {
    "name": "ЛАБОРАТОРИЯ",
    "columns": [
      {
        "name": "К/Л",
        "type": "integer"
      },
      {
        "name": "Название",
        "type": "text"
      },
      {
        "name": "Адрес",
        "type": "text"
      }
    ],
    "primaryKey": [
      "К/Л"
    ],
    "foreignKeys": []
  },
  {
    "name": "АНАЛИЗ",
    "columns": [
      {
        "name": "Р/Н",
        "type": "integer"
      },
      {
        "name": "К/Л",
        "type": "integer"
      },
      {
        "name": "Т/А",
        "type": "text"
      },
      {
        "name": "Н/Д",
        "type": "date"
      },
      {
        "name": "Н/В",
        "type": "time"
      },
      {
        "name": "Н/Н",
        "type": "integer"
      },
      {
        "name": "Состояние",
        "type": "text"
      }
    ],
    "primaryKey": [
      "Н/Н"
    ],
    "foreignKeys": [
      {
        "columns": [
          "Р/Н"
        ],
        "relation": "ПАЦИЕНТ"
      },
      {
        "columns": [
          "К/Л"
        ],
        "relation": "ЛАБОРАТОРИЯ"
      }
    ]
  },
  {
    "name": "БОЛЬНИЦА-ЛАБОРАТОРИЯ",
    "columns": [
      {
        "name": "К/Б",
        "type": "integer"
      },
      {
        "name": "К/Л",
        "type": "integer"
      }
    ],
    "primaryKey": [
      "К/Б",
      "К/Л"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/Б"
        ],
        "relation": "БОЛЬНИЦА"
      },
      {
        "columns": [
          "К/Л"
        ],
        "relation": "ЛАБОРАТОРИЯ"
      }
    ]
  },
  {
    "name": "ВРАЧ-ПАЦИЕНТ",
    "columns": [
      {
        "name": "К/В",
        "type": "integer"
      },
      {
        "name": "Р/Н",
        "type": "integer"
      }
    ],
    "primaryKey": [
      "К/В",
      "Р/Н"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/В"
        ],
        "relation": "ВРАЧ"
      },
      {
        "columns": [
          "Р/Н"
        ],
        "relation": "ПАЦИЕНТ"
      }
    ]
  },
  {
    "name": "РАЗМЕЩЕНИЕ",
    "columns": [
      {
        "name": "К/Б",
        "type": "integer"
      },
      {
        "name": "Н/П",
        "type": "integer"
      },
      {
        "name": "Н/К",
        "type": "integer"
      },
      {
        "name": "Р/Н",
        "type": "integer"
      }
    ],
    "primaryKey": [
      "К/Б",
      "Н/П",
      "Н/К"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/Б",
          "Н/П"
        ],
        "relation": "ПАЛАТА"
      },
      {
        "columns": [
          "Р/Н"
        ],
        "relation": "ПАЦИЕНТ"
      }
    ]
  },
  {
    "name": "ТЕЛЕФОН БОЛЬНИЦЫ",
    "columns": [
      {
        "name": "К/Б",
        "type": "integer"
      },
      {
        "name": "Телефон",
        "type": "text"
      }
    ],
    "primaryKey": [
      "К/Б",
      "Телефон"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/Б"
        ],
        "relation": "БОЛЬНИЦА"
      }
    ]
  },
  {
    "name": "ТЕЛЕФОН ЛАБОРАТОРИИ",
    "columns": [
      {
        "name": "К/Л",
        "type": "integer"
      },
      {
        "name": "Телефон",
        "type": "text"
      }
    ],
    "primaryKey": [
      "К/Л",
      "Телефон"
    ],
    "foreignKeys": [
      {
        "columns": [
          "К/Л"
        ],
        "relation": "ЛАБОРАТОРИЯ"
      }
    ]
  }
];
export const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';

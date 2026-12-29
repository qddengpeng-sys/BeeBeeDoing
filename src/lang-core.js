;(()=>{
 const pack=Object.create(null)
 const data=`工作台|工作臺|Workspace|Рабочая область|Área de trabajo|Área de trabalho|ワークスペース
日历|日曆|Calendar|Календарь|Calendario|Calendário|カレンダー
项目|專案|Projects|Проекты|Proyectos|Projetos|プロジェクト
AI 对话|AI 對話|AI chats|Чаты с ИИ|Chats con IA|Chats com IA|AI チャット
资源库|資源庫|Library|Библиотека|Biblioteca|Biblioteca|ライブラリ
设计工具|設計工具|Design tools|Дизайн|Diseño|Design|デザインツール
个人助理|個人助理|Assistant|Ассистент|Asistente|Assistente|アシスタント
专家与技能|專家與技能|Experts & skills|Эксперты и навыки|Expertos y habilidades|Especialistas e habilidades|専門家とスキル
新建对话|新增對話|New chat|Новый чат|Nuevo chat|Novo chat|新規チャット
进行中的项目|進行中的專案|Active projects|Активные проекты|Proyectos activos|Projetos ativos|進行中のプロジェクト
最近对话|最近對話|Recent chats|Недавние чаты|Chats recientes|Chats recentes|最近のチャット
回收站|資源回收筒|Trash|Корзина|Papelera|Lixeira|ゴミ箱
新建项目|新增專案|New project|Новый проект|Nuevo proyecto|Novo projeto|新規プロジェクト
收起边栏|收合側欄|Collapse sidebar|Свернуть панель|Ocultar barra lateral|Recolher barra lateral|サイドバーを閉じる
展开边栏|展開側欄|Expand sidebar|Развернуть панель|Mostrar barra lateral|Expandir barra lateral|サイドバーを開く
搜索|搜尋|Search|Поиск|Buscar|Pesquisar|検索
新建|新增|New|Создать|Crear|Criar|新規
消息与提醒|訊息與提醒|Notifications|Уведомления|Notificaciones|Notificações|通知とリマインダー
账户与设置|帳號與設定|Account & settings|Аккаунт и настройки|Cuenta y ajustes|Conta e configurações|アカウントと設定
本机空间|本機空間|Local workspace|Локальное пространство|Espacio local|Espaço local|ローカル
个人账户|個人帳號|Personal account|Личный аккаунт|Cuenta personal|Conta pessoal|個人アカウント
资料仅在这台 Mac 保存。|資料只儲存在這台 Mac 上。|Data stays on this Mac.|Данные хранятся только на этом Mac.|Los datos se guardan solo en este Mac.|Os dados ficam neste Mac.|データはこの Mac のみに保存されます。
免费用户|免費使用者|Free|Бесплатно|Gratis|Grátis|無料
已登录|已登入|Signed in|Вход выполнен|Sesión iniciada|Sessão iniciada|ログイン済み
个人资料|個人資料|Profile|Профиль|Perfil|Perfil|プロフィール
恢复会话|恢復工作階段|Resume session|Восстановить сеанс|Recuperar sesión|Retomar sessão|セッションを再開
登录|登入|Sign in|Войти|Iniciar sesión|Entrar|ログイン
注册|註冊|Sign up|Регистрация|Registrarse|Cadastrar-se|新規登録
退出账户|登出|Sign out|Выйти|Cerrar sesión|Sair|ログアウト
免登录使用。已有 BeeBeeDoing 账户也可登录独立工作区。|免登入使用。已有 BeeBeeDoing 帳號也可登入獨立工作區。|Work locally without signing in, or sign in to your BeeBeeDoing workspace.|Работайте без входа или войдите в свою рабочую область BeeBeeDoing.|Trabaja sin iniciar sesión o accede a tu espacio de BeeBeeDoing.|Trabalhe sem entrar ou acesse seu espaço no BeeBeeDoing.|ログインせずに利用できます。BeeBeeDoing アカウントで専用のスペースにもログインできます。
界面语言|介面語言|Language|Язык интерфейса|Idioma|Idioma|表示言語
按 IP 自动设置|依 IP 自動設定|Detect via IP|Определить по IP|Detectar por IP|Detectar por IP|IP で自動設定
点击检测会向 Cloudflare 查询 IP 所在地区，仅用于推荐界面语言。不会发送工作资料。|點擊偵測會向 Cloudflare 查詢 IP 所在地區，僅用於選擇介面語言。不會傳送工作資料。|Detection asks Cloudflare for your IP region to set the language. No work data is sent.|Для выбора языка Cloudflare определит регион по IP. Рабочие данные не передаются.|Cloudflare consultará la región de tu IP para elegir el idioma. No se enviarán datos de trabajo.|O Cloudflare identifica a região do IP para definir o idioma. Nenhum dado de trabalho é enviado.|言語の設定にのみ Cloudflare で IP の地域を確認します。作業データは送信しません。
正在检测地区…|正在偵測地區…|Detecting region…|Определение региона…|Detectando región…|Detectando região…|地域を確認中…
正在保存…|正在儲存…|Saving…|Сохранение…|Guardando…|Salvando…|保存中…
已根据 IP 设置语言|已依 IP 設定語言|Language set by IP|Язык выбран по IP|Idioma elegido por IP|Idioma definido por IP|IP に基づき言語を設定しました
未匹配地区，已使用系统语言|未符合地區，已使用系統語言|No region match. Using the system language.|Регион не найден. Выбран язык системы.|Sin coincidencias. Se usa el idioma del sistema.|Região não encontrada. Usando o idioma do sistema.|地域が一致しないためシステム言語を使用します。
未匹配地区，已使用简体中文|未符合地區，已使用簡體中文|No region match. Using Simplified Chinese.|Регион не найден. Выбран упрощённый китайский.|Sin coincidencias. Se usa chino simplificado.|Região não encontrada. Usando chinês simplificado.|地域が一致しないため簡体字中国語を使用します。
语言已保存|語言已儲存|Language saved|Язык сохранён|Idioma guardado|Idioma salvo|言語を保存しました
未能设置语言，已保留原设置。|無法設定語言，已保留原設定。|Could not change the language. Previous settings retained.|Не удалось изменить язык. Настройки сохранены.|No se pudo cambiar el idioma. Se conservó el ajuste anterior.|Não foi possível trocar o idioma. A opção anterior foi mantida.|言語を変更できなかったため、元の設定を維持しています。
首页称呼|首頁稱呼|Your name|Ваше имя|Tu nombre|Seu nome|表示名
助理称呼|助理稱呼|Assistant name|Имя ассистента|Nombre del asistente|Nome do assistente|アシスタント名
保存称呼|儲存稱呼|Save names|Сохранить имена|Guardar nombres|Salvar nomes|名前を保存
提醒与日结|提醒與日結|Reminders & daily review|Напоминания и итоги дня|Avisos y resumen diario|Lembretes e resumo diário|リマインダーと日報
菜单栏运行时提醒，每天 01:00 整理本机任务和执行记录，错过后补做。|於選單列執行時提醒，每日 01:00 彙整本機任務與執行記錄，錯過後補做。|Get reminders while the app runs in the menu bar. Local tasks and runs are summarized at 01:00 or at the next opportunity.|Напоминания работают из строки меню. Итоги местных задач и действий подводятся в 01:00 либо при следующей возможности.|Recibe avisos desde la barra de menús. Las tareas y la actividad se resumen a la 01:00 o cuando sea posible.|Receba lembretes na barra de menus. O resumo local é feito à 01:00 ou assim que possível.|メニューバーで実行中に通知します。毎日 01:00 にタスクと履歴をまとめ、未実行時は次回に処理します。
到期提醒|到期提醒|Due reminders|Напоминания о сроках|Avisos de vencimiento|Lembretes de prazo|期限通知
AI 渠道|AI 服務|AI services|Сервисы ИИ|Servicios de IA|Serviços de IA|AI サービス
切换渠道总会经过确认，登录方式和可用额度以原客户端为准。|切換服務會先確認，登入方式與可用額度以原用戶端為準。|Confirm before switching. Sign-in and allowances depend on the provider.|Смена сервиса требует подтверждения. Способ входа и лимиты зависят от сервиса.|Cada cambio requiere confirmación. El acceso y los límites dependen del proveedor.|Cada troca pede confirmação. O acesso e os limites dependem do provedor.|切り替えは確認後に行います。ログイン方法と利用枠は提供元によって異なります。
已找到本机组件|已找到本機元件|Installed|Установлено|Instalado|Instalado|インストール済み
本机未找到组件|找不到本機元件|Not installed|Не установлено|Sin instalar|Não instalado|未インストール
使用 ChatGPT 订阅|使用 ChatGPT 訂閱|ChatGPT subscription|Подписка ChatGPT|Suscripción a ChatGPT|Assinatura do ChatGPT|ChatGPT サブスクリプション
使用原账户积分|使用原帳號點數|Account credits|Кредиты аккаунта|Créditos de la cuenta|Créditos da conta|アカウントのポイント
检查登录方式|檢查登入方式|Check sign-in|Проверить вход|Ver acceso|Verificar acesso|ログイン方法を確認
腾讯账号登录|騰訊帳號登入|Sign in with Tencent|Войти через Tencent|Acceder con Tencent|Entrar com Tencent|Tencent でログイン
默认|預設|Default|По умолчанию|Predeterminado|Padrão|既定
数据与备份|資料與備份|Data & backups|Данные и резервные копии|Datos y copias de seguridad|Dados e backups|データとバックアップ
自动保留最近一周的本机快照。手动导出为明文 JSON，含对话、画板和索引，不含源文件、凭据与成果文件。请妥善保管。|自動保留最近一週的本機快照。手動匯出的明文 JSON 含對話、畫板和索引，不含原始檔、憑證和成果檔。請妥善保管。|Local snapshots are kept for one week. Unencrypted JSON exports include chats, boards and indexes, excluding originals, credentials and output files. Store securely.|Локальные копии хранятся неделю. Незашифрованный JSON содержит чаты, доски и индексы без исходников, учётных данных и результатов. Храните в защищённом месте.|Se guarda una semana de copias locales. El JSON sin cifrar incluye chats, tableros e índices, sin originales, credenciales ni resultados. Guárdalo de forma segura.|Cópias locais são mantidas por uma semana. O JSON sem criptografia contém conversas, quadros e índices, sem originais, credenciais ou arquivos gerados. Guarde com segurança.|ローカルの履歴は 1 週間保持されます。暗号化されていない JSON には会話、ボード、索引が含まれます。原本、認証情報、成果物は含みません。安全に保管してください。
打开目录|開啟目錄|Open folder|Открыть папку|Abrir carpeta|Abrir pasta|フォルダを開く
还原|還原|Restore|Восстановить|Restaurar|Restaurar|復元
导出|匯出|Export|Экспорт|Exportar|Exportar|書き出し
聊天记录|聊天記錄|Chat history|История чатов|Historial de chats|Histórico de conversas|チャット履歴
自动查找下载和桌面上的 ChatGPT 导出 ZIP 或 JSON，仅导入对话文字，跳过相同编号。|自動搜尋下載與桌面的 ChatGPT 匯出 ZIP 或 JSON，僅匯入對話文字，略過相同編號。|Find ChatGPT ZIP or JSON exports in Downloads and Desktop. Import text only and skip duplicate IDs.|Искать ZIP и JSON из ChatGPT в загрузках и на рабочем столе. Импортируется только текст без повторных ID.|Busca archivos ZIP o JSON de ChatGPT en Descargas y Escritorio. Importa solo texto y omite duplicados.|Busca ZIP ou JSON do ChatGPT em Downloads e na Mesa. Importa apenas texto e ignora duplicatas.|ダウンロードとデスクトップで ChatGPT の ZIP または JSON を検索します。会話のテキストだけを取り込み、同じ ID はスキップします。
另选文件|另選檔案|Choose file|Выбрать файл|Elegir archivo|Escolher arquivo|ファイルを選択
一键导入|一鍵匯入|Import|Импорт|Importar|Importar|インポート
第三方许可|第三方授權|Third-party licenses|Лицензии третьих сторон|Licencias de terceros|Licenças de terceiros|サードパーティライセンス
个人工作台|個人工作臺|Personal workspace|Личная рабочая область|Espacio personal|Espaço pessoal|個人ワークスペース
本机版。关闭主窗口后留在菜单栏，按 ⌘ Q 完全退出。|本機版。關閉主視窗後留在選單列，按 ⌘ Q 完全結束。|Local edition. Closing the window keeps the app in the menu bar. Press ⌘ Q to quit.|Локальная версия. После закрытия окна приложение остаётся в строке меню. Для выхода нажмите ⌘ Q.|Versión local. Al cerrar la ventana sigue en la barra de menús. Pulsa ⌘ Q para salir.|Versão local. Fechar a janela mantém o app na barra de menus. Pressione ⌘ Q para sair.|ローカル版。ウィンドウを閉じてもメニューバーに残ります。⌘ Q で終了します。
取消|取消|Cancel|Отмена|Cancelar|Cancelar|キャンセル
确认|確認|Confirm|Подтвердить|Confirmar|Confirmar|確認
确定|確定|OK|ОК|Aceptar|OK|OK
关闭|關閉|Close|Закрыть|Cerrar|Fechar|閉じる
保存|儲存|Save|Сохранить|Guardar|Salvar|保存
已保存|已儲存|Saved|Сохранено|Guardado|Salvo|保存済み
保存修改|儲存變更|Save changes|Сохранить изменения|Guardar cambios|Salvar alterações|変更を保存
删除|刪除|Delete|Удалить|Eliminar|Excluir|削除
恢复|還原|Restore|Восстановить|Restaurar|Restaurar|復元
归档|封存|Archive|В архив|Archivar|Arquivar|アーカイブ
取消归档|取消封存|Unarchive|Из архива|Desarchivar|Desarquivar|アーカイブ解除
置顶|置頂|Pin|Закрепить|Fijar|Fixar|固定
取消置顶|取消置頂|Unpin|Открепить|Desfijar|Desafixar|固定解除
移到回收站|移到資源回收筒|Move to Trash|В корзину|Mover a la papelera|Mover para a lixeira|ゴミ箱に移動
编辑|編輯|Edit|Изменить|Editar|Editar|編集
复制|複製|Copy|Копировать|Copiar|Copiar|コピー
打开|開啟|Open|Открыть|Abrir|Abrir|開く
返回|返回|Back|Назад|Volver|Voltar|戻る
下一步|下一步|Next|Далее|Siguiente|Avançar|次へ
继续|繼續|Continue|Продолжить|Continuar|Continuar|続行
全部|全部|All|Все|Todo|Tudo|すべて
更多操作|更多操作|More actions|Другие действия|Más acciones|Mais ações|その他の操作
全局搜索|全域搜尋|Search workspace|Общий поиск|Búsqueda global|Pesquisa global|全体検索
搜索客户、项目、任务、对话与资源|搜尋客戶、專案、任務、對話與資源|Search clients, projects, tasks, chats and assets|Поиск клиентов, проектов, задач, чатов и ресурсов|Buscar clientes, proyectos, tareas, chats y recursos|Pesquisar clientes, projetos, tarefas, conversas e recursos|顧客、プロジェクト、タスク、チャット、素材を検索
对话|對話|Chats|Чаты|Chats|Conversas|チャット
任务|任務|Tasks|Задачи|Tareas|Tarefas|タスク
产物|成果|Outputs|Результаты|Resultados|Resultados|成果物
夜深了|夜深了|Hello|Доброй ночи|Buenas noches|Boa noite|こんばんは
早上好|早安|Good morning|Доброе утро|Buenos días|Bom dia|おはようございます
中午好|午安|Hello|Добрый день|Hola|Olá|こんにちは
下午好|午安|Good afternoon|Добрый день|Buenas tardes|Boa tarde|こんにちは
晚上好|晚安|Good evening|Добрый вечер|Buenas noches|Boa noite|こんばんは
当前事项|目前事項|Current work|Текущие дела|Trabajo actual|Trabalho atual|現在の作業
筛选|篩選|Filter|Фильтр|Filtrar|Filtrar|絞り込み
筛选当前事项|篩選目前事項|Filter work|Фильтр дел|Filtrar tareas|Filtrar tarefas|作業を絞り込む
工作状态|工作狀態|Status|Статус|Estado|Estado|ステータス
更新时间|更新時間|Updated|Обновление|Actualización|Atualização|更新日時
全部时间|全部時間|Any time|За всё время|Cualquier fecha|Qualquer data|全期間
最近 7 天|最近 7 天|Last 7 days|За 7 дней|Últimos 7 días|Últimos 7 dias|過去 7 日間
最近 30 天|最近 30 天|Last 30 days|За 30 дней|Últimos 30 días|Últimos 30 dias|過去 30 日間
重置筛选|重設篩選|Reset filters|Сбросить фильтры|Restablecer filtros|Redefinir filtros|絞り込みを解除
查看事项|查看事項|Show items|Показать|Ver elementos|Ver itens|項目を表示
返回当前事项|返回目前事項|Current work|Текущие дела|Trabajo actual|Trabalho atual|現在の作業
查看全部工作|查看全部工作|View all|Все дела|Ver todo|Ver tudo|すべて表示
全部状态|全部狀態|All statuses|Все статусы|Todos los estados|Todos os estados|全ステータス
进行中|進行中|In progress|В работе|En curso|Em andamento|進行中
待处理|待處理|Pending|К выполнению|Pendiente|Pendente|未処理
已完成|已完成|Done|Готово|Hecho|Concluído|完了
待验收|待驗收|To review|На проверке|Por revisar|Para revisão|確認待ち
已逾期|已逾期|Overdue|Просрочено|Vencido|Atrasado|期限切れ
已归档|已封存|Archived|В архиве|Archivado|Arquivado|アーカイブ済み
未排期|未排程|Unscheduled|Без даты|Sin fecha|Sem data|日程未定
计划中|計畫中|Planned|В планах|Planificado|Planejado|計画中
失败|失敗|Failed|Ошибка|Error|Falha|失敗
设计出图|設計出圖|Design|Дизайн|Diseño|Design|デザイン
跟单|跟單|Follow-up|Заказы|Seguimiento|Pedidos|受注管理
联系客户|聯絡客戶|Outreach|Связь|Contactos|Contatos|顧客対応
约见客户|約見客戶|Meetings|Встречи|Reuniones|Reuniões|商談
自媒体运营|社群媒體營運|Social media|Соцсети|Redes|Redes sociais|SNS 運用
其他|其他|Other|Прочее|Otros|Outros|その他
今天|今天|Today|Сегодня|Hoy|Hoje|今日
全天|全天|All day|Весь день|Todo el día|Dia inteiro|終日
今日待办|今日待辦|Due today|На сегодня|Para hoy|Para hoje|今日の予定
上月|上月|Previous month|Предыдущий месяц|Mes anterior|Mês anterior|前月
下月|下月|Next month|Следующий месяц|Mes siguiente|Próximo mês|翌月
当日重点|當日重點|Priority|В приоритете|Prioridad|Prioridade|今日の重要事項
下一项|下一項|Up next|Далее|Siguiente|Próximo|次の予定
完整日历|完整日曆|Full calendar|Весь календарь|Calendario completo|Calendário completo|カレンダーを開く
本月财务|本月財務|This month|За месяц|Este mes|Este mês|今月の収支
明细|明細|Details|Детали|Detalles|Detalhes|詳細
收款|收款|Income|Доход|Ingresos|Receita|入金
支出|支出|Expenses|Расход|Gastos|Despesas|支出
利润|利潤|Profit|Прибыль|Beneficio|Lucro|利益
建议|建議|Suggestions|Советы|Sugerencias|Sugestões|提案
工作回顾|工作回顧|Review|Обзор|Resumen|Resumo|振り返り
上下文洞察|脈絡分析|Insights|Обзор|Indicadores|Indicadores|統計
连接与用量|連線與用量|Usage|Лимиты|Uso|Uso|利用状況
无限画布|無限畫布|Canvas|Холст|Lienzo|Tela|キャンバス
今天没有到期事项。可以从最近的工作继续。|今天沒有到期事項。可以繼續最近的工作。|Nothing due today. Pick up where you left off.|На сегодня дел нет. Можно продолжить недавнюю работу.|Nada vence hoy. Retoma tu último trabajo.|Nada vence hoje. Continue seu último trabalho.|本日期限の予定はありません。前回の作業を続けられます。
没有符合条件的工作。|沒有符合條件的工作。|No matching work.|Совпадений нет.|No hay coincidencias.|Nenhum resultado.|該当する作業はありません。
查看所有当前事项|查看所有目前事項|Show current work|Показать текущие дела|Ver trabajo actual|Ver trabalho atual|現在の作業をすべて表示
管理事项|管理事項|Manage item|Управление|Administrar|Gerenciar|項目を管理
标为已交付|標為已交付|Mark delivered|Сдано|Marcar entregado|Marcar como entregue|納品済みにする
重新打开|重新開啟|Reopen|Открыть заново|Reabrir|Reabrir|再開
重命名与分类|重新命名與分類|Rename & categorize|Имя и категория|Nombre y categoría|Nome e categoria|名前と分類
修改日程和提醒|修改行程與提醒|Edit schedule & reminders|Изменить план и напоминания|Editar agenda y avisos|Editar agenda e lembretes|予定と通知を編集
会话设置|對話設定|Chat settings|Настройки чата|Ajustes de chat|Configuração do chat|チャット設定
恢复到当前事项|還原到目前事項|Restore to current work|Вернуть в работу|Restaurar al trabajo actual|Restaurar ao trabalho atual|現在の作業に戻す`
 for(const row of data.split('\n')){
   const [key,...languages]=row.split('|')
   pack[key]=languages
 }
 ;(globalThis.beeLangPacks??=[]).push(pack)
})()

/**
 * CrewBoard Internationalization Module
 * Supports: zh (Chinese), en (English)
 * Usage: t('key'), t('key', {param: value}), setLang('en'), applyI18n()
 */
(function () {
  'use strict';

  var translations = { zh: {}, en: {} };

  // --- common ---
  Object.assign(translations.zh, {
    'common.save': '保存', 'common.cancel': '取消', 'common.delete': '删除',
    'common.edit': '编辑', 'common.create': '新建', 'common.search': '搜索...',
    'common.search_hint': '支持中文、全拼、首字母和中拼混输；多个关键词用空格分隔',
    'common.open_menu': '打开菜单', 'common.close_menu': '关闭菜单', 'common.close': '关闭', 'common.clear': '清除',
    'common.loading': '加载中…', 'common.load_failed': '加载失败',
    'common.save_failed': '保存失败', 'common.delete_failed': '删除失败',
    'common.update_failed': '更新失败',
    'common.yes': '是', 'common.no': '否',
    'common.confirm': '确定', 'common.notes': '备注', 'common.name': '姓名',
    'common.email': '邮箱', 'common.phone': '手机', 'common.password': '密码',
    'common.date': '日期', 'common.from': '从', 'common.to': '至',
    'common.hours': '小时', 'common.days': '天', 'common.project': '项目',
    'common.client': '客户', 'common.archive': '存档', 'common.restore': '恢复',
    'common.year': '年', 'common.month': '月', 'common.day': '日'
  });
  Object.assign(translations.en, {
    'common.save': 'Save', 'common.cancel': 'Cancel', 'common.delete': 'Delete',
    'common.edit': 'Edit', 'common.create': 'New', 'common.search': 'Search...',
    'common.search_hint': 'Search Chinese, pinyin, initials or mixed text; separate keywords with spaces',
    'common.open_menu': 'Open menu', 'common.close_menu': 'Close menu', 'common.close': 'Close', 'common.clear': 'Clear',
    'common.loading': 'Loading…', 'common.load_failed': 'Load failed',
    'common.save_failed': 'Save failed', 'common.delete_failed': 'Delete failed',
    'common.update_failed': 'Update failed',
    'common.yes': 'Yes', 'common.no': 'No',
    'common.confirm': 'Confirm', 'common.notes': 'Notes', 'common.name': 'Name',
    'common.email': 'Email', 'common.phone': 'Phone', 'common.password': 'Password',
    'common.date': 'Date', 'common.from': 'From', 'common.to': 'To',
    'common.hours': 'Hours', 'common.days': 'days', 'common.project': 'Project',
    'common.client': 'Client', 'common.archive': 'Archive', 'common.restore': 'Restore',
    'common.year': '', 'common.month': '', 'common.day': ''
  });

  // --- nav ---
  Object.assign(translations.zh, {
    'nav.brand': '神马排班', 'nav.schedule': '资源排程', 'nav.timesheets': '工时表',
    'nav.reports': '报表', 'nav.resources': '人员管理', 'nav.projects': '客户 & 项目',
    'nav.enterprise': '企业管理', 'nav.account': '账号管理', 'nav.logout': '退出登录'
  });
  Object.assign(translations.en, {
    'nav.brand': 'CrewBoard', 'nav.schedule': 'Schedule', 'nav.timesheets': 'Timesheets',
    'nav.reports': 'Reports', 'nav.resources': 'Resources', 'nav.projects': 'Clients & Projects',
    'nav.enterprise': 'Enterprise', 'nav.account': 'Account', 'nav.logout': 'Logout'
  });

  // --- auth ---
  Object.assign(translations.zh, {
    'auth.app_title': '神马排班CrewBoard',
    'auth.hero_title_1': '高效团队资源', 'auth.hero_title_2': '排程与管理',
    'auth.hero_desc': '统一管理团队排程、工时追踪和项目资源，让协作更高效。',
    'auth.feature_schedule': '可视化排程',
    'auth.feature_schedule_desc': '拖拽式日历视图，一目了然掌握团队动态',
    'auth.feature_timesheet': '工时追踪',
    'auth.feature_timesheet_desc': '精确记录每日工时，自动生成利用率报表',
    'auth.feature_reports': '数据报表',
    'auth.feature_reports_desc': '多维度分析，支持 Excel 导出与人民币核算',
    'auth.feature_collab': '企业协作',
    'auth.feature_collab_desc': '多角色权限管理，钉钉/企微/飞书消息通知',
    'auth.local_deploy': '本地部署版本',
    'auth.local_deploy_desc': '数据安全存储在您的服务器',
    'auth.login_title': '欢迎回来', 'auth.login_desc': '登录您的账号以继续使用神马排班',
    'auth.login_id_label': '手机号 / 邮箱', 'auth.login_id_placeholder': '请输入手机号或邮箱',
    'auth.login_pwd_label': '密码', 'auth.login_pwd_placeholder': '请输入密码',
    'auth.login_btn': '登录',
    'auth.login_demo': '演示账号: admin@company.com / admin123',
    'auth.forgot_password': '忘记密码？', 'auth.no_account': '还没有账号？',
    'auth.register_link': '立即注册', 'auth.register_title': '创建账号',
    'auth.register_desc': '注册后即可创建或加入企业，开始管理团队资源',
    'auth.register_name_label': '姓名', 'auth.register_name_placeholder': '请输入姓名',
    'auth.register_phone_label': '手机号', 'auth.register_phone_placeholder': '手机号',
    'auth.register_optional': '选填', 'auth.register_email_label': '邮箱',
    'auth.register_email_placeholder': '邮箱地址',
    'auth.register_email_hint': '手机号和邮箱请至少填写一项，用于登录',
    'auth.register_pwd_label': '密码', 'auth.register_pwd_placeholder': '请设置密码（至少6位）',
    'auth.register_btn': '注册', 'auth.has_account': '已有账号？',
    'auth.back_to_login': '返回登录',
    'auth.first_login_title': '设置您的密码',
    'auth.first_login_desc': '您正在使用初始密码登录，请立即设置一个专属密码以保障账号安全。',
    'auth.new_pwd_label': '新密码', 'auth.new_pwd_placeholder': '请设置新密码（至少6位）',
    'auth.confirm_pwd_label': '确认新密码', 'auth.confirm_pwd_placeholder': '再次输入新密码',
    'auth.first_login_btn': '确认设置密码',
    'auth.forgot_title': '忘记密码',
    'auth.forgot_desc': '输入您的注册邮箱，我们将发送密码重置链接',
    'auth.forgot_email_label': '邮箱地址',
    'auth.forgot_email_placeholder': '请输入注册时使用的邮箱',
    'auth.forgot_send_btn': '发送重置链接',
    'auth.reset_title': '重置密码', 'auth.reset_desc': '请设置您的新密码',
    'auth.reset_btn': '确认重置密码',
    'auth.err_empty_login': '请输入账号和密码', 'auth.err_login_failed': '登录失败',
    'auth.err_empty_register': '请填写姓名和密码',
    'auth.err_need_contact': '手机号和邮箱请至少填写一项',
    'auth.err_register_failed': '注册失败',
    'auth.err_pwd_min': '密码至少6位',
    'auth.err_pwd_empty': '请填写新密码和确认密码',
    'auth.err_pwd_mismatch': '两次输入的密码不一致',
    'auth.err_set_pwd_failed': '设置失败，请重试',
    'auth.btn_setting': '设置中...',
    'auth.pwd_set_success': '密码设置成功，欢迎使用神马排班！',
    'auth.err_empty_email': '请输入邮箱地址',
    'auth.btn_sending': '发送中...', 'auth.btn_sent': '已发送',
    'auth.err_send_failed': '发送失败，请稍后重试',
    'auth.reset_link_sent': '重置链接已发送到您的邮箱，请查收（30分钟内有效）',
    'auth.err_invalid_link': '无效的重置链接',
    'auth.err_link_expired': '链接无效或已过期',
    'auth.reset_success': '密码重置成功，正在跳转登录...',
    'auth.btn_resetting': '重置中...', 'auth.err_reset_failed': '重置失败',
    'auth.reset_account': '重置账号：',
    'auth.tagline': '让排程更简单，让协作更高效',
    'auth.fc_schedule_desc': '拖拽式日历视图',
    'auth.fc_timesheet_desc': '精确记录每日工时',
    'auth.fc_reports_desc': '多维度分析导出'
  });
  Object.assign(translations.en, {
    'auth.app_title': 'CrewBoard',
    'auth.hero_title_1': 'Efficient Team Resource', 'auth.hero_title_2': 'Scheduling & Management',
    'auth.hero_desc': 'Unified team scheduling, time tracking and project resources for better collaboration.',
    'auth.feature_schedule': 'Visual Scheduling',
    'auth.feature_schedule_desc': 'Drag-and-drop calendar view for team overview',
    'auth.feature_timesheet': 'Time Tracking',
    'auth.feature_timesheet_desc': 'Accurate daily hour logging with auto utilization reports',
    'auth.feature_reports': 'Data Reports',
    'auth.feature_reports_desc': 'Multi-dimensional analysis, Excel export & CNY accounting',
    'auth.feature_collab': 'Team Collaboration',
    'auth.feature_collab_desc': 'Multi-role permissions, DingTalk/WeCom/Feishu notifications',
    'auth.local_deploy': 'Self-hosted Version',
    'auth.local_deploy_desc': 'Data securely stored on your server',
    'auth.login_title': 'Welcome Back', 'auth.login_desc': 'Sign in to continue using CrewBoard',
    'auth.login_id_label': 'Phone / Email', 'auth.login_id_placeholder': 'Enter phone or email',
    'auth.login_pwd_label': 'Password', 'auth.login_pwd_placeholder': 'Enter password',
    'auth.login_btn': 'Sign In',
    'auth.login_demo': 'Demo: admin@company.com / admin123',
    'auth.forgot_password': 'Forgot password?', 'auth.no_account': "Don't have an account?",
    'auth.register_link': 'Sign Up', 'auth.register_title': 'Create Account',
    'auth.register_desc': 'Register to create or join an enterprise',
    'auth.register_name_label': 'Name', 'auth.register_name_placeholder': 'Enter your name',
    'auth.register_phone_label': 'Phone', 'auth.register_phone_placeholder': 'Phone number',
    'auth.register_optional': 'Optional', 'auth.register_email_label': 'Email',
    'auth.register_email_placeholder': 'Email address',
    'auth.register_email_hint': 'Please provide at least phone or email for login',
    'auth.register_pwd_label': 'Password', 'auth.register_pwd_placeholder': 'Set password (min 6 chars)',
    'auth.register_btn': 'Sign Up', 'auth.has_account': 'Already have an account?',
    'auth.back_to_login': 'Back to Login',
    'auth.first_login_title': 'Set Your Password',
    'auth.first_login_desc': 'You are using the initial password. Please set a new password for security.',
    'auth.new_pwd_label': 'New Password', 'auth.new_pwd_placeholder': 'Set new password (min 6 chars)',
    'auth.confirm_pwd_label': 'Confirm New Password', 'auth.confirm_pwd_placeholder': 'Re-enter new password',
    'auth.first_login_btn': 'Confirm Password',
    'auth.forgot_title': 'Forgot Password',
    'auth.forgot_desc': 'Enter your registered email for a reset link',
    'auth.forgot_email_label': 'Email Address',
    'auth.forgot_email_placeholder': 'Enter registered email',
    'auth.forgot_send_btn': 'Send Reset Link',
    'auth.reset_title': 'Reset Password', 'auth.reset_desc': 'Set your new password',
    'auth.reset_btn': 'Confirm Reset',
    'auth.err_empty_login': 'Please enter account and password', 'auth.err_login_failed': 'Login failed',
    'auth.err_empty_register': 'Please fill in name and password',
    'auth.err_need_contact': 'Please provide at least phone or email',
    'auth.err_register_failed': 'Registration failed',
    'auth.err_pwd_min': 'Password must be at least 6 characters',
    'auth.err_pwd_empty': 'Please fill in new and confirm password',
    'auth.err_pwd_mismatch': 'Passwords do not match',
    'auth.err_set_pwd_failed': 'Failed, please try again',
    'auth.btn_setting': 'Setting...',
    'auth.pwd_set_success': 'Password set successfully. Welcome to CrewBoard!',
    'auth.err_empty_email': 'Please enter email address',
    'auth.btn_sending': 'Sending...', 'auth.btn_sent': 'Sent',
    'auth.err_send_failed': 'Send failed, please try again',
    'auth.reset_link_sent': 'Reset link sent to your email (valid for 30 minutes)',
    'auth.err_invalid_link': 'Invalid reset link',
    'auth.err_link_expired': 'Link is invalid or expired',
    'auth.reset_success': 'Password reset successfully, redirecting to login...',
    'auth.btn_resetting': 'Resetting...', 'auth.err_reset_failed': 'Reset failed',
    'auth.reset_account': 'Reset account:',
    'auth.tagline': 'Simpler scheduling, smoother collaboration',
    'auth.fc_schedule_desc': 'Drag-and-drop calendar view',
    'auth.fc_timesheet_desc': 'Accurate daily time tracking',
    'auth.fc_reports_desc': 'Multi-dimensional analytics & export'
  });

  // --- schedule ---
  Object.assign(translations.zh, {
    'schedule.title': '资源排程', 'schedule.week_view': '周视图', 'schedule.month_view': '月视图',
    'schedule.this_week': '本周', 'schedule.this_month': '本月',
    'schedule.new_booking': '新建预订', 'schedule.add_booking': '添加预订',
    'schedule.edit_booking': '编辑预订', 'schedule.delete_booking': '删除预订',
    'schedule.save_changes': '保存更改', 'schedule.project_client': '项目 / 客户',
    'schedule.select_project': '-- 选择项目 --', 'schedule.no_client': '未分配客户',
    'schedule.resource': '人员',
    'schedule.search_resource': '姓名 / 团队 / 职位（支持拼音）…', 'schedule.search_project': '项目 / 客户 / 编号（支持拼音）…',
    'schedule.no_match_people': '没有匹配的人员，请减少关键词或清空搜索', 'schedule.no_match_projects': '没有匹配的项目，请减少关键词或清空搜索',
    'schedule.hours_per_day': '小时/天',
    'schedule.minutes': '分钟', 'schedule.booker': '预定人',
    'schedule.optional_notes': '可选备注...', 'schedule.tentative': '暂定预订',
    'schedule.add_leave': '添加休假', 'schedule.edit_leave': '编辑休假',
    'schedule.leave_type': '休假类型', 'schedule.leave_vacation': '年假',
    'schedule.leave_sick': '病假', 'schedule.leave_personal': '事假',
    'schedule.leave_holiday': '法定假期', 'schedule.leave_other': '加班调休',
    'schedule.leave_label': '请假', 'schedule.leave_makeup': '调休上班',
    'schedule.staff_multiselect': '人员（可多选）', 'schedule.select_team_all': '一键全选', 'schedule.delete_leave': '删除休假',
    'schedule.no_edit_permission': '无权编辑此排程',
    'schedule.no_leave_permission': '无权管理此人休假',
    'schedule.duplicate_booking': '该日期已有相同排程',
    'schedule.skip_leave_title': '部分日期有休假',
    'schedule.skip_leave_body': '以下日期已有休假：{dates}。\n是否跳过这些日期，其余照常安排？',
    'schedule.skip_leave_ok': '跳过并继续',
    'schedule.confirm_delete_leave': '删除这条休假记录？',
    'schedule.out_of_view': '目标日期超出当前视图范围',
    'schedule.booking_created': '排程已添加', 'schedule.booking_updated': '排程已更新',
    'schedule.booking_deleted': '排程已删除', 'schedule.booking_extended': '排程已延长',
    'schedule.booking_shortened': '排程已缩短',
    'schedule.drag_further_to_shorten': '继续向左拖动可缩短排程',
    'schedule.leave_added': '休假已添加', 'schedule.leave_updated': '休假已更新',
    'schedule.leave_deleted': '休假已删除', 'schedule.add_leave_failed': '添加休假失败',
    'schedule.leave_click_hint': '点击编辑',
    'schedule.leave_date_conflict': '该日期已有休假记录，请选择其他日期',
    'schedule.update_failed': '更新失败，请重试', 'schedule.extend_failed': '延长失败，请重试',
    'schedule.overload_notice': '已超出日产能',
    'schedule.shorten_failed': '缩短失败，请重试', 'schedule.move_failed': '移动失败，已恢复原排程',
    'schedule.move_conflict': '目标日期已有排程，无法移动',
    'schedule.move': '移动',
    'schedule.all_dates_have_leave': '所有日期已有排程',
    'schedule.project': '项目', 'schedule.days': '天',
    'schedule.batch_edit': '批量编辑排程', 'schedule.save_all': '保存全部',
    'schedule.delete_all': '删除全部', 'schedule.date_range': '日期范围',
    'schedule.edit_span_confirm': '此排程是连续多天安排的一部分，是否批量编辑全部？',
    'schedule.edit_span_hint': '点击「确定」批量编辑所有天；点击「取消」只编辑当天',
    'schedule.batch_updated': '批量更新成功', 'schedule.batch_deleted': '批量删除成功',
    'schedule.invalid_hours': '请输入有效工时',
    'schedule.week_short': '{week}周',
    'schedule.end_before_start': '结束日期不能早于开始日期',
    'schedule.dates_already_booked': '{dates} 已有该项目排程，保持不变',
    'schedule.split_span': '选择编辑范围',
    'schedule.edit_scope': '编辑范围',
    'schedule.edit_this_day': '仅当天',
    'schedule.edit_all_days': '全部天数',
    'schedule.edit_scope_day_hint': '只修改点击的这一天。改工时/项目后，会自动与相邻天分离。',
    'schedule.edit_scope_all_hint': '将项目、工时、暂定状态与备注同步到连续段内全部天数（各天日期不变）。',
    'schedule.edit_left_part': '编辑左侧部分（含当天）',
    'schedule.edit_right_part': '编辑右侧部分',
    'schedule.split_booking': '分割排程',
    'schedule.cannot_split': '无法在此处分割',
    'schedule.split_ready': '已分割，点击任一部分可编辑',
    'schedule.split_failed': '分割失败，请重试',
    'schedule.book_holidays_btn': '一键预订法定节假日',
    'schedule.select_date_range': '请选择日期范围',
    'schedule.select_dates': '请至少选择一天',
    'schedule.date_mode': '日期选择方式',
    'schedule.date_mode_range': '连续区间',
    'schedule.date_mode_pick': '多选日期',
    'schedule.date_mode_pick_hint': '点击日历选择任意多天（可连续或不连续）；相邻天会自动连成一段排程。',
    'schedule.add_date': '添加',
    'schedule.clear_dates': '清空',
    'schedule.no_dates_selected': '尚未选择日期',
    'schedule.book_holidays_confirm_title': '预订法定节假日？', 'schedule.book_holidays_confirm_ok': '预订',
    'schedule.book_holidays_confirm_prompt': '将为所选人员预订 {start} 至 {end} 之间所有落在周一至周五的法定节假日。',
    'schedule.book_holidays_success': '成功预订了 {count} 天的法定节假日！',
    'schedule.book_holidays_none': '所选时间段内没有周一至周五的法定节假日。',
    'schedule.book_holidays_failed': '一键预订法定节假日失败',
    'schedule.undo': '撤销',
    'schedule.undone': '已撤销',
    'schedule.undo_failed': '撤销失败，请重试',
    'schedule.hud_create': '新建排程',
    'schedule.hud_extend': '延长',
    'schedule.hud_shrink': '缩短',
    'schedule.hud_move': '移动',
    'schedule.hud_unchanged': '原位',
    'schedule.hud_will_delete': '松手将移除此排程',
    'schedule.hud_leave_conflict': '包含休假日期',
    'schedule.hud_dup_conflict': '目标日已有同项目排程',
    'schedule.hud_out_of_view': '超出当前视图范围',
    'schedule.hud_overload': '超负荷 · 最高 {max}h / {cap}h',
    'schedule.moved_days': '已移动 {days} 天',
    'schedule.extended_days': '已延长 {days} 天',
    'schedule.shortened_days': '已缩短 {days} 天',
    'schedule.hud_reassign': '改派',
    'schedule.hud_copy': '复制',
    'schedule.reassigned_to': '已改派给 {name}',
    'schedule.copied_to_resource': '已复制排程给 {name}',
    'schedule.booking_copied': '排程已复制',
    'schedule.copy_failed': '复制失败，请重试',
    'schedule.confirmed': '已确认',
    'schedule.hover_hint': '单击编辑 · 右键快捷操作 · 拖拽改期/改派 · Alt拖拽复制',
    'schedule.ctx_hours': '快捷工时',
    'schedule.ctx_tentative': '设为暂定',
    'schedule.ctx_confirm': '设为已确认',
    'schedule.ctx_move': '移动到…',
    'schedule.move_pick': '移动「{project}」（{days}天）：点选新的开始日期，也可换到其他人员',
    'schedule.filter_more': '筛选',
    'schedule.a11y_booked': '已排 {hours} 小时',
    'schedule.a11y_free': '空闲',
    'schedule.sc_grid': '在日期、排程和人员之间移动',
    'schedule.sc_open': '编辑所选排程 / 在空白处新建',
    'schedule.sc_menu': '打开快捷菜单（可移动、改工时、删除）',
    'schedule.ctx_dup_next': '复制到下一天',
    'schedule.ctx_split': '在此后拆分',
    'schedule.ctx_edit': '完整编辑…',
    'schedule.ctx_delete_day': '删除当天',
    'schedule.ctx_delete_span': '删除整段 ({count}天)',
    'schedule.hours_changed': '工时已改为 {hours}h',
    'schedule.status_tentative': '已设为暂定',
    'schedule.status_confirmed': '已设为已确认',
    'schedule.filter_search': '搜索人员 / 团队 / 拼音…',
    'schedule.filter_all_teams': '全部团队',
    'schedule.filter_all_projects': '全部项目（聚光灯）',
    'schedule.filter_cap_label': '负荷筛选',
    'schedule.filter_cap_all': '全部',
    'schedule.filter_cap_avail': '有空余',
    'schedule.filter_cap_over': '超负荷',
    'schedule.filter_clear': '清除筛选',
    'schedule.no_filter_match': '没有符合当前筛选条件的人员',
    'schedule.rem_hours': '余 {hours}h',
    'schedule.team_members': '{count}人',
    'schedule.shortcuts_title': '键盘与交互快捷键',
    'schedule.sc_prev_next': '上一周期 / 下一周期',
    'schedule.sc_today': '回到本周 / 本月',
    'schedule.sc_views': '切换周视图 / 月视图',
    'schedule.sc_new': '新建排程',
    'schedule.sc_undo': '撤销上次操作',
    'schedule.sc_copy': '按住 Alt 拖拽复制排程',
    'schedule.sc_context': '右键排程条打开快捷菜单'
  });
  Object.assign(translations.en, {
    'schedule.title': 'Schedule', 'schedule.week_view': 'Week', 'schedule.month_view': 'Month',
    'schedule.this_week': 'This Week', 'schedule.this_month': 'This Month',
    'schedule.new_booking': 'New Booking', 'schedule.add_booking': 'Add Booking',
    'schedule.edit_booking': 'Edit Booking', 'schedule.delete_booking': 'Delete Booking',
    'schedule.save_changes': 'Save Changes', 'schedule.project_client': 'Project / Client',
    'schedule.select_project': '-- Select Project --', 'schedule.no_client': 'No Client',
    'schedule.resource': 'Resource',
    'schedule.search_resource': 'Name / team / position or pinyin…', 'schedule.search_project': 'Project / client / code or pinyin…',
    'schedule.no_match_people': 'No matching people. Try fewer keywords or clear the search.', 'schedule.no_match_projects': 'No matching projects. Try fewer keywords or clear the search.',
    'schedule.hours_per_day': 'hours/day',
    'schedule.minutes': 'minutes', 'schedule.booker': 'Booked by',
    'schedule.optional_notes': 'Optional notes...', 'schedule.tentative': 'Tentative',
    'schedule.add_leave': 'Add Leave', 'schedule.edit_leave': 'Edit Leave',
    'schedule.leave_type': 'Leave Type', 'schedule.leave_vacation': 'Vacation',
    'schedule.leave_sick': 'Sick Leave', 'schedule.leave_personal': 'Personal Leave',
    'schedule.leave_holiday': 'Public Holiday', 'schedule.leave_other': 'Overtime Compensation',
    'schedule.leave_label': 'Leave', 'schedule.leave_makeup': 'Makeup Work',
    'schedule.staff_multiselect': 'Staff (multi-select)', 'schedule.select_team_all': 'Select All', 'schedule.delete_leave': 'Delete Leave',
    'schedule.no_edit_permission': 'No permission to edit this schedule',
    'schedule.no_leave_permission': 'No permission to manage this leave',
    'schedule.duplicate_booking': 'Same schedule already exists on this date',
    'schedule.skip_leave_title': 'Some dates are on leave',
    'schedule.skip_leave_body': 'There is leave on {dates}.\nSkip those dates and book the rest?',
    'schedule.skip_leave_ok': 'Skip and continue',
    'schedule.confirm_delete_leave': 'Delete this leave record?',
    'schedule.out_of_view': 'Target date is out of current view range',
    'schedule.booking_created': 'Schedule added', 'schedule.booking_updated': 'Schedule updated',
    'schedule.booking_deleted': 'Schedule deleted', 'schedule.booking_extended': 'Schedule extended',
    'schedule.booking_shortened': 'Schedule shortened',
    'schedule.drag_further_to_shorten': 'Drag further left to shorten',
    'schedule.leave_added': 'Leave added', 'schedule.leave_updated': 'Leave updated',
    'schedule.leave_deleted': 'Leave deleted', 'schedule.add_leave_failed': 'Failed to add leave',
    'schedule.leave_click_hint': 'Click to edit',
    'schedule.leave_date_conflict': 'That date already has a leave entry — pick another date',
    'schedule.update_failed': 'Update failed, please retry', 'schedule.extend_failed': 'Extend failed, please retry',
    'schedule.overload_notice': 'Over daily capacity',
    'schedule.shorten_failed': 'Shorten failed, please retry', 'schedule.move_failed': 'Move failed, schedule restored',
    'schedule.move_conflict': 'Target date already has a schedule',
    'schedule.move': 'Move',
    'schedule.all_dates_have_leave': 'All dates already have schedules',
    'schedule.project': 'Project', 'schedule.days': 'days',
    'schedule.batch_edit': 'Batch Edit Schedule', 'schedule.save_all': 'Save All',
    'schedule.delete_all': 'Delete All', 'schedule.date_range': 'Date Range',
    'schedule.edit_span_confirm': 'This schedule is part of a multi-day span. Edit all together?',
    'schedule.edit_span_hint': 'Click OK to edit all days; Cancel to edit only this day',
    'schedule.batch_updated': 'Batch update successful', 'schedule.batch_deleted': 'Batch delete successful',
    'schedule.invalid_hours': 'Please enter valid hours',
    'schedule.week_short': 'W{week}',
    'schedule.end_before_start': 'End date cannot be before start date',
    'schedule.dates_already_booked': '{dates} already had this project and was left as is',
    'schedule.split_span': 'Select Edit Range',
    'schedule.edit_scope': 'Edit Scope',
    'schedule.edit_this_day': 'This day only',
    'schedule.edit_all_days': 'All days',
    'schedule.edit_scope_day_hint': 'Only the day you clicked. Changing hours or project will automatically separate it from neighboring days.',
    'schedule.edit_scope_all_hint': 'Apply project, hours, tentative flag and notes to every day in the continuous span (dates stay put).',
    'schedule.edit_left_part': 'Edit Left Part (including this day)',
    'schedule.edit_right_part': 'Edit Right Part',
    'schedule.split_booking': 'Split Schedule',
    'schedule.cannot_split': 'Cannot split here',
    'schedule.split_ready': 'Split complete. Click either part to edit',
    'schedule.split_failed': 'Split failed, please retry',
    'schedule.book_holidays_btn': 'Book Public Holidays',
    'schedule.select_date_range': 'Please select a date range',
    'schedule.select_dates': 'Please select at least one day',
    'schedule.date_mode': 'Date selection mode',
    'schedule.date_mode_range': 'Date range',
    'schedule.date_mode_pick': 'Pick days',
    'schedule.date_mode_pick_hint': 'Click the calendar to select any days (contiguous or not). Adjacent days form one continuous booking bar.',
    'schedule.add_date': 'Add',
    'schedule.clear_dates': 'Clear',
    'schedule.no_dates_selected': 'No dates selected',
    'schedule.book_holidays_confirm_title': 'Book public holidays?', 'schedule.book_holidays_confirm_ok': 'Book holidays',
    'schedule.book_holidays_confirm_prompt': 'This books every Monday-to-Friday public holiday between {start} and {end} for the selected people.',
    'schedule.book_holidays_success': 'Successfully booked {count} day(s) of public holidays!',
    'schedule.book_holidays_none': 'No Monday-to-Friday public holidays found in the selected date range.',
    'schedule.book_holidays_failed': 'Failed to book public holidays',
    'schedule.undo': 'Undo',
    'schedule.undone': 'Undone',
    'schedule.undo_failed': 'Undo failed, please retry',
    'schedule.hud_create': 'New booking',
    'schedule.hud_extend': 'Extend',
    'schedule.hud_shrink': 'Shorten',
    'schedule.hud_move': 'Move',
    'schedule.hud_unchanged': 'Original',
    'schedule.hud_will_delete': 'Release to remove booking',
    'schedule.hud_leave_conflict': 'Overlaps leave',
    'schedule.hud_dup_conflict': 'Duplicate project on target date',
    'schedule.hud_out_of_view': 'Outside current view',
    'schedule.hud_overload': 'Overloaded · max {max}h / {cap}h',
    'schedule.moved_days': 'Moved {days}d',
    'schedule.extended_days': 'Extended by {days}d',
    'schedule.shortened_days': 'Shortened by {days}d',
    'schedule.hud_reassign': 'Reassign',
    'schedule.hud_copy': 'Copy',
    'schedule.reassigned_to': 'Reassigned to {name}',
    'schedule.copied_to_resource': 'Copied schedule to {name}',
    'schedule.booking_copied': 'Schedule copied',
    'schedule.copy_failed': 'Copy failed, please retry',
    'schedule.confirmed': 'Confirmed',
    'schedule.hover_hint': 'Click to edit · Right-click quick actions · Drag to move/reassign · Alt+Drag to copy',
    'schedule.ctx_hours': 'Quick hours',
    'schedule.ctx_tentative': 'Mark as tentative',
    'schedule.ctx_confirm': 'Mark as confirmed',
    'schedule.ctx_move': 'Move to…',
    'schedule.move_pick': 'Moving "{project}" ({days}d): pick the new start day, or another person',
    'schedule.filter_more': 'Filters',
    'schedule.a11y_booked': '{hours}h booked',
    'schedule.a11y_free': 'free',
    'schedule.sc_grid': 'Move between days, bookings and people',
    'schedule.sc_open': 'Edit the selected booking / book an empty day',
    'schedule.sc_menu': 'Quick menu (move, hours, delete)',
    'schedule.ctx_dup_next': 'Duplicate to next day',
    'schedule.ctx_split': 'Split after this day',
    'schedule.ctx_edit': 'Full edit…',
    'schedule.ctx_delete_day': 'Delete this day',
    'schedule.ctx_delete_span': 'Delete entire span ({count}d)',
    'schedule.hours_changed': 'Hours updated to {hours}h',
    'schedule.status_tentative': 'Marked as tentative',
    'schedule.status_confirmed': 'Marked as confirmed',
    'schedule.filter_search': 'Search people / team / pinyin…',
    'schedule.filter_all_teams': 'All teams',
    'schedule.filter_all_projects': 'Spotlight project',
    'schedule.filter_cap_label': 'Capacity filter',
    'schedule.filter_cap_all': 'All',
    'schedule.filter_cap_avail': 'Available',
    'schedule.filter_cap_over': 'Overloaded',
    'schedule.filter_clear': 'Clear',
    'schedule.no_filter_match': 'No staff match current filters',
    'schedule.rem_hours': '+{hours}h free',
    'schedule.team_members': '{count}',
    'schedule.shortcuts_title': 'Shortcuts & Interactions',
    'schedule.sc_prev_next': 'Previous / Next period',
    'schedule.sc_today': 'Jump to today',
    'schedule.sc_views': 'Week / Month view',
    'schedule.sc_new': 'New booking',
    'schedule.sc_undo': 'Undo last action',
    'schedule.sc_copy': 'Hold Alt + Drag to duplicate',
    'schedule.sc_context': 'Right-click booking for quick actions'
  });

  // --- timesheets ---
  Object.assign(translations.zh, {
    'timesheets.title': '工时表', 'timesheets.this_week': '本周',
    'timesheets.copy_from_schedule': '从排程复制',
    'timesheets.copy_tooltip': '将本周排程工时复制到工时表',
    'timesheets.project': '项目', 'timesheets.total': '合计',
    'timesheets.no_records': '本周暂无排班或工时记录',
    'timesheets.empty_hint': '选一个项目直接填写工时，或先到排程里安排这一周。',
    'timesheets.pick_project': '选择项目…', 'timesheets.add_project': '添加项目',
    'timesheets.view_schedule': '查看本周排程',
    'timesheets.note_needs_hours': '备注会和工时一起保存，请先填写这一格的工时',
    'timesheets.no_hours_to_copy': '本周排程中没有可复制的工时',
    'timesheets.all_filled': '所有格子已有工时，未覆盖',
    'timesheets.copied': '已从排程复制', 'timesheets.records': '条工时',
    'timesheets.skipped': '条已有记录',
    'timesheets.hours_saved': '工时已保存', 'timesheets.save_hours': '保存工时',
    'timesheets.synced_from_schedule': '已从排程同步',
    'timesheets.sync_hint': '蓝色底纹格子为排程同步，可直接修改后保存',
    'timesheets.no_permission': '无编辑权限',
    'timesheets.add_notes': '添加备注',
    'timesheets.draft_saved': '草稿已自动保存',
    'timesheets.draft_restored': '已恢复草稿',
    'timesheets.no_changes': '没有变更需要保存'
  });
  Object.assign(translations.en, {
    'timesheets.title': 'Timesheets', 'timesheets.this_week': 'This Week',
    'timesheets.copy_from_schedule': 'Copy from Schedule',
    'timesheets.copy_tooltip': "Copy this week's scheduled hours to timesheet",
    'timesheets.project': 'Project', 'timesheets.total': 'Total',
    'timesheets.no_records': 'No schedule or timesheet records this week',
    'timesheets.empty_hint': 'Pick a project to enter hours directly, or plan this week in the schedule first.',
    'timesheets.pick_project': 'Choose a project…', 'timesheets.add_project': 'Add project',
    'timesheets.view_schedule': "View this week's schedule",
    'timesheets.note_needs_hours': 'A note is saved together with its hours. Enter hours for this day first',
    'timesheets.no_hours_to_copy': 'No hours to copy from schedule',
    'timesheets.all_filled': 'All cells already have records, not overwritten',
    'timesheets.copied': 'Copied from schedule', 'timesheets.records': 'hour records',
    'timesheets.skipped': 'existing records skipped',
    'timesheets.hours_saved': 'Hours saved', 'timesheets.save_hours': 'Save Hours',
    'timesheets.synced_from_schedule': 'Auto-synced from schedule',
    'timesheets.sync_hint': 'Blue-tinted cells are auto-synced from schedule, edit freely before saving',
    'timesheets.no_permission': 'No edit permission',
    'timesheets.add_notes': 'Add notes',
    'timesheets.draft_saved': 'Draft auto-saved',
    'timesheets.draft_restored': 'Draft restored',
    'timesheets.no_changes': 'No changes to save'
  });

  // --- reports ---
  Object.assign(translations.zh, {
    'reports.title': '报表', 'reports.utilization': '利用率报表',
    'reports.project_report': '项目报表', 'reports.this_week': '本周',
    'reports.last_week': '上周', 'reports.this_month': '本月',
    'reports.last_month': '上月', 'reports.this_quarter': '本季度',
    'reports.this_year': '今年', 'reports.generate': '生成报表',
    'reports.export_excel': '导出 Excel', 'reports.member': '成员',
    'reports.role': '角色', 'reports.team': '组别',
    'reports.booked_hours': '预订工时', 'reports.actual_hours': '实际工时',
    'reports.available_hours': '可用工时', 'reports.scheduled_hours': '已排工时',
    'reports.budget_hours': '预算工时', 'reports.utilization_pct': '利用率',
    'reports.progress': '进度', 'reports.rate_cny': '费率(¥/h)',
    'reports.team_util_dist': '团队利用率分布',
    'reports.hours_dist': '工时分布（已排 vs 实际）',
    'reports.hours_composition': '工时构成（预订 vs 可用）',
    'reports.top10_budget': '项目预算消耗（前10）',
    'reports.working_days': '工作日', 'reports.avg_utilization': '平均利用率',
    'reports.total_booked': '总预订工时', 'reports.total_available': '总可用工时',
    'reports.total_projects': '项目总数', 'reports.over_budget': '已超出预算',
    'reports.idle': '空闲', 'reports.no_member_data': '该时段无成员数据',
    'reports.no_project_data': '该时段无项目数据',
    'reports.select_range': '请选择日期范围', 'reports.exporting': '正在导出...',
    'reports.click_member': '点击查看成员贡献', 'reports.click_detail': '点击查看详情',
    'reports.member_hours_breakdown': '按成员工时拆分', 'reports.scope_hours_breakdown': '按工作内容(Scope)工时拆分',
    'reports.work_scope': '工作内容(Scope)', 'reports.no_scope_data': '该时段无工作内容数据'
  });
  Object.assign(translations.en, {
    'reports.title': 'Reports', 'reports.utilization': 'Utilization Report',
    'reports.project_report': 'Project Report', 'reports.this_week': 'This Week',
    'reports.last_week': 'Last Week', 'reports.this_month': 'This Month',
    'reports.last_month': 'Last Month', 'reports.this_quarter': 'This Quarter',
    'reports.this_year': 'This Year', 'reports.generate': 'Generate Report',
    'reports.export_excel': 'Export Excel', 'reports.member': 'Member',
    'reports.role': 'Role', 'reports.team': 'Team',
    'reports.booked_hours': 'Booked Hours', 'reports.actual_hours': 'Actual Hours',
    'reports.available_hours': 'Available Hours', 'reports.scheduled_hours': 'Scheduled Hours',
    'reports.budget_hours': 'Budget Hours', 'reports.utilization_pct': 'Utilization',
    'reports.progress': 'Progress', 'reports.rate_cny': 'Rate(¥/h)',
    'reports.team_util_dist': 'Team Utilization Distribution',
    'reports.hours_dist': 'Hours Distribution (Scheduled vs Actual)',
    'reports.hours_composition': 'Hours Composition (Booked vs Available)',
    'reports.top10_budget': 'Top 10 Project Budget Consumption',
    'reports.working_days': 'Working Days', 'reports.avg_utilization': 'Average Utilization',
    'reports.total_booked': 'Total Booked Hours', 'reports.total_available': 'Total Available Hours',
    'reports.total_projects': 'Total Projects', 'reports.over_budget': 'Over Budget',
    'reports.idle': 'Idle', 'reports.no_member_data': 'No member data for this period',
    'reports.no_project_data': 'No project data for this period',
    'reports.select_range': 'Please select date range', 'reports.exporting': 'Exporting...',
    'reports.click_member': 'Click to view member contribution', 'reports.click_detail': 'Click for details',
    'reports.member_hours_breakdown': 'Member Hours Breakdown', 'reports.scope_hours_breakdown': 'Scope Hours Breakdown',
    'reports.work_scope': 'Work Scope', 'reports.no_scope_data': 'No scope data for this period'
  });

  // --- manage resources ---
  Object.assign(translations.zh, {
    'manage.resource_status': '人员状态', 'manage.active_resources': '启用中',
    'manage.resource_archived_status': '已存档', 'manage.archive_resource': '存档人员',
    'manage.reactivate_resource': '重新启用', 'manage.no_archived_resources': '暂无已存档人员',
    'manage.archive_resource_hint': '存档后，人员将从排班和人员选择列表隐藏，历史排班、休假及工时保留。可随时重新启用；关联账号的登录权限不变。',
    'manage.confirm_archive_resource': '存档「{name}」？',
    'manage.archive_resource_effect': '该人员将从排班和人员选择列表隐藏，现有排班、休假及工时保留，重新启用后可继续使用。关联账号的登录权限不变。',
    'manage.resource_archived': '人员已存档，可在「已存档」中重新启用',
    'manage.resource_reactivated': '人员已重新启用',
    'manage.resources_title': '人员管理', 'manage.add_resource': '添加人员',
    'manage.position': '职位', 'manage.hours_day': '工时/天',
    'manage.permissions': '系统权限', 'manage.account_status': '账号状态',
    'manage.admin': '管理员', 'manage.manager': '经理', 'manage.basic_user': '基础用户',
    'manage.linked': '已关联', 'manage.unregistered': '未注册', 'manage.ungrouped': '未分组',
    'manage.no_resources': '暂无人员，点击上方按钮添加',
    'manage.load_failed': '加载人员失败', 'manage.permission_updated': '权限已更新',
    'manage.add_resource_title': '添加人员', 'manage.edit_resource_title': '编辑人员',
    'manage.delete_resource': '删除人员', 'manage.enter_name': '请输入姓名',
    'manage.input_name': '输入姓名', 'manage.position_label': '职位 / 职务',
    'manage.position_placeholder': '如：前端开发', 'manage.email_address': '邮箱地址',
    'manage.team_label': '组别', 'manage.team_placeholder': '如：开发组',
    'manage.color_label': '标识颜色', 'manage.billable': '计费项目 (Billable)',
    'manage.confirm_delete_resource': '删除此人员？',
    'manage.resource_added': '人员已添加', 'manage.resource_updated': '人员信息已更新',
    'manage.resource_deleted': '人员已删除',
    'manage.co_managed_projects': '协同管理的项目', 'manage.no_active_projects': '暂无活跃项目'
  });
  Object.assign(translations.en, {
    'manage.resource_status': 'Resource status', 'manage.active_resources': 'Active',
    'manage.resource_archived_status': 'Archived', 'manage.archive_resource': 'Archive resource',
    'manage.reactivate_resource': 'Reactivate', 'manage.no_archived_resources': 'No archived resources',
    'manage.archive_resource_hint': 'Archived resources are hidden from scheduling and resource pickers. Bookings, leave and timesheets are retained. Reactivate at any time; linked account access stays unchanged.',
    'manage.confirm_archive_resource': 'Archive "{name}"?',
    'manage.archive_resource_effect': 'This resource will be hidden from scheduling and resource pickers. Existing bookings, leave and timesheets are retained and available after reactivation. Linked account access stays unchanged.',
    'manage.resource_archived': 'Resource archived. Reactivate from the Archived list.',
    'manage.resource_reactivated': 'Resource reactivated',
    'manage.resources_title': 'Resources', 'manage.add_resource': 'Add Resource',
    'manage.position': 'Position', 'manage.hours_day': 'Hours/Day',
    'manage.permissions': 'Permissions', 'manage.account_status': 'Account Status',
    'manage.admin': 'Admin', 'manage.manager': 'Manager', 'manage.basic_user': 'Basic User',
    'manage.linked': 'Linked', 'manage.unregistered': 'Unregistered', 'manage.ungrouped': 'Ungrouped',
    'manage.no_resources': 'No resources yet, click button above to add',
    'manage.load_failed': 'Failed to load resources', 'manage.permission_updated': 'Permissions updated',
    'manage.add_resource_title': 'Add Resource', 'manage.edit_resource_title': 'Edit Resource',
    'manage.delete_resource': 'Delete Resource', 'manage.enter_name': 'Please enter name',
    'manage.input_name': 'Enter name', 'manage.position_label': 'Position / Title',
    'manage.position_placeholder': 'e.g. Frontend Developer', 'manage.email_address': 'Email address',
    'manage.team_label': 'Team', 'manage.team_placeholder': 'e.g. Dev Team',
    'manage.color_label': 'Color', 'manage.billable': 'Billable',
    'manage.confirm_delete_resource': 'Delete this resource?',
    'manage.resource_added': 'Resource added', 'manage.resource_updated': 'Resource updated',
    'manage.resource_deleted': 'Resource deleted',
    'manage.co_managed_projects': 'Co-managed Projects', 'manage.no_active_projects': 'No active projects'
  });

  // --- colors ---
  Object.assign(translations.zh, {
    'color.ink_black': '墨黑', 'color.sky_blue': '天蓝', 'color.deep_red': '深红',
    'color.light_red': '浅红', 'color.red': '红色', 'color.pink': '粉色',
    'color.brown': '棕色', 'color.terracotta': '陶土', 'color.apricot': '杏色',
    'color.orange': '橙色', 'color.dark_brown': '深棕', 'color.yellow_green': '黄绿',
    'color.lemon': '柠檬黄', 'color.emerald': '翠绿', 'color.dark_green': '深绿',
    'color.mint': '薄荷绿', 'color.dark_cyan': '深青', 'color.cyan': '青色',
    'color.sky_blue2': '天蓝', 'color.dark_blue': '深蓝', 'color.blue': '蓝色',
    'color.blue_purple': '蓝紫', 'color.purple': '紫色', 'color.light_purple': '淡紫',
    'color.amber': '琥珀', 'color.gray': '灰色', 'color.warm_gray': '暖灰',
    'color.cool_gray': '冷灰'
  });
  Object.assign(translations.en, {
    'color.ink_black': 'Ink Black', 'color.sky_blue': 'Sky Blue', 'color.deep_red': 'Deep Red',
    'color.light_red': 'Light Red', 'color.red': 'Red', 'color.pink': 'Pink',
    'color.brown': 'Brown', 'color.terracotta': 'Terracotta', 'color.apricot': 'Apricot',
    'color.orange': 'Orange', 'color.dark_brown': 'Dark Brown', 'color.yellow_green': 'Yellow Green',
    'color.lemon': 'Lemon', 'color.emerald': 'Emerald', 'color.dark_green': 'Dark Green',
    'color.mint': 'Mint', 'color.dark_cyan': 'Dark Cyan', 'color.cyan': 'Cyan',
    'color.sky_blue2': 'Sky Blue', 'color.dark_blue': 'Dark Blue', 'color.blue': 'Blue',
    'color.blue_purple': 'Blue Purple', 'color.purple': 'Purple', 'color.light_purple': 'Light Purple',
    'color.amber': 'Amber', 'color.gray': 'Gray', 'color.warm_gray': 'Warm Gray',
    'color.cool_gray': 'Cool Gray'
  });

  // --- manage projects/clients ---
  Object.assign(translations.zh, {
    'manage.projects_tab': '项目', 'manage.clients_tab': '客户', 'manage.archive_tab': '存档',
    'manage.select_all_projects': '全选项目', 'manage.bulk_archive': '批量存档',
    'manage.selected_count': '已选 {count} 个项目', 'manage.clear_selection': '清除选择',
    'manage.bulk_archive_confirm': '存档以下 {count} 个项目？',
    'manage.select_project': '选择项目 {name}',
    'manage.project_name': '项目名称', 'manage.project_code': '项目编号',
    'manage.project_notes': '项目备注', 'manage.client_name': '客户名称',
    'manage.billing': '计费', 'manage.linked_projects': '关联项目', 'manage.period': '周期',
    'manage.create_client': '创建客户', 'manage.create_project': '创建项目',
    'manage.edit_client': '编辑客户', 'manage.edit_project': '编辑项目',
    'manage.new_client': '新建客户', 'manage.new_project': '新建项目',
    'manage.delete_client': '删除客户', 'manage.delete_project': '删除项目',
    'manage.enter_client_name': '请输入客户名称', 'manage.enter_project_name': '请输入项目名称',
    'manage.select_client': '选择客户',
    'manage.no_clients': '暂无客户，点击', 'manage.no_projects': '暂无项目，点击',
    'manage.no_archived': '暂无存档项目或客户',
    'manage.client_created': '客户已创建', 'manage.project_created': '项目已创建',
    'manage.client_updated': '客户信息已更新', 'manage.project_updated': '项目信息已更新',
    'manage.client_deleted': '客户已删除', 'manage.project_deleted': '项目已删除',
    'manage.client_archived': '客户已存档', 'manage.project_archived': '项目已存档',
    'manage.client_restored': '客户已恢复', 'manage.project_restored': '项目已恢复',
    'manage.archive_failed': '存档失败', 'manage.restore_failed': '恢复失败',
    'manage.confirm_delete_client': '删除此客户？',
    'manage.confirm_delete_project': '删除此项目？',
    'manage.confirm_archive_client': '存档客户「{name}」？',
    'manage.archive_client_projects': '{count} 个关联项目会一并存档。',
    'manage.archive_is_reversible': '之后可以在「存档」标签页中恢复。',
    'manage.delete_client_projects': '{count} 个关联项目会保留。',
    'manage.delete_is_final': '删除后无法恢复；如果以后可能还要用，请改用存档。',
    'manage.permanent_delete': '确定永久删除此项目吗？此操作不可恢复。',
    'manage.search_resources': '姓名 / 团队 / 职位 / 邮箱 / 手机…',
    'manage.search_clients': '客户名称 / 备注（支持拼音）…',
    'manage.search_archived': '项目 / 客户 / 编号 / 客户备注…',
    'manage.no_match_clients': '没有匹配的客户，请减少关键词或清空搜索',
    'manage.no_match_projects': '没有匹配的项目，请减少关键词或清空搜索',
    'manage.no_match_resources': '没有匹配的人员，请减少关键词或清空搜索',
    'manage.no_match_archived': '没有匹配的存档项，请减少关键词或清空搜索',
    'manage.archive_client': '存档客户', 'manage.archive_project': '存档项目',
    'manage.permanent_delete_btn': '永久删除'
  });
  Object.assign(translations.en, {
    'manage.projects_tab': 'Projects', 'manage.clients_tab': 'Clients', 'manage.archive_tab': 'Archived',
    'manage.select_all_projects': 'Select all projects', 'manage.bulk_archive': 'Archive selected',
    'manage.selected_count': '{count} selected', 'manage.clear_selection': 'Clear selection',
    'manage.bulk_archive_confirm': 'Archive these projects ({count})?',
    'manage.select_project': 'Select project {name}',
    'manage.project_name': 'Project Name', 'manage.project_code': 'Project Code',
    'manage.project_notes': 'Project Notes', 'manage.client_name': 'Client Name',
    'manage.billing': 'Billing', 'manage.linked_projects': 'Linked Projects', 'manage.period': 'Period',
    'manage.create_client': 'Create Client', 'manage.create_project': 'Create Project',
    'manage.edit_client': 'Edit Client', 'manage.edit_project': 'Edit Project',
    'manage.new_client': 'New Client', 'manage.new_project': 'New Project',
    'manage.delete_client': 'Delete Client', 'manage.delete_project': 'Delete Project',
    'manage.enter_client_name': 'Please enter client name', 'manage.enter_project_name': 'Please enter project name',
    'manage.select_client': 'Select Client',
    'manage.no_clients': 'No clients, click', 'manage.no_projects': 'No projects, click',
    'manage.no_archived': 'No archived items',
    'manage.client_created': 'Client created', 'manage.project_created': 'Project created',
    'manage.client_updated': 'Client updated', 'manage.project_updated': 'Project updated',
    'manage.client_deleted': 'Client deleted', 'manage.project_deleted': 'Project deleted',
    'manage.client_archived': 'Client archived', 'manage.project_archived': 'Project archived',
    'manage.client_restored': 'Client restored', 'manage.project_restored': 'Project restored',
    'manage.archive_failed': 'Archive failed', 'manage.restore_failed': 'Restore failed',
    'manage.confirm_delete_client': 'Delete this client?',
    'manage.confirm_delete_project': 'Delete this project?',
    'manage.confirm_archive_client': 'Archive client "{name}"?',
    'manage.archive_client_projects': 'Linked projects archived with it: {count}.',
    'manage.archive_is_reversible': 'You can restore this later from the Archived tab.',
    'manage.delete_client_projects': 'Linked projects that will be kept: {count}.',
    'manage.delete_is_final': 'This cannot be undone. If you may need it again, archive it instead.',
    'manage.permanent_delete': 'Permanently delete this project? This cannot be undone.',
    'manage.search_resources': 'Name / team / position / email / phone…',
    'manage.search_clients': 'Client name / notes or pinyin…',
    'manage.search_archived': 'Project / client / code / client notes…',
    'manage.no_match_clients': 'No matching clients. Try fewer keywords or clear the search.',
    'manage.no_match_projects': 'No matching projects. Try fewer keywords or clear the search.',
    'manage.no_match_resources': 'No matching resources. Try fewer keywords or clear the search.',
    'manage.no_match_archived': 'No matching archived items. Try fewer keywords or clear the search.',
    'manage.archive_client': 'Archive Client', 'manage.archive_project': 'Archive Project',
    'manage.permanent_delete_btn': 'Permanently Delete'
  });

  // --- enterprise ---
  Object.assign(translations.zh, {
    'enterprise.title': '企业管理', 'enterprise.create': '创建企业',
    'enterprise.name_label': '企业名称', 'enterprise.name_placeholder': '输入企业名称',
    'enterprise.join': '加入企业', 'enterprise.invite_code_label': '企业邀请码',
    'enterprise.invite_code_placeholder': '输入企业邀请码',
    'enterprise.message_label': '附言（可选）', 'enterprise.message_placeholder': '简单介绍自己',
    'enterprise.create_btn': '创建企业', 'enterprise.join_btn': '加入企业',
    'enterprise.enter_name': '请输入企业名称', 'enterprise.enter_code': '请输入企业邀请码',
    'enterprise.created': '企业已创建', 'enterprise.create_failed': '创建失败，请重试',
    'enterprise.join_submitted': '申请已提交，请等待管理员审批',
    'enterprise.join_failed': '申请失败，请检查邀请码',
    'enterprise.info': '企业信息',
    'enterprise.invite_code_desc': '邀请码（分享给同事加入）',
    'enterprise.requests': '加入申请',
    'enterprise.request_email': '成员邮箱地址', 'enterprise.request_name': '成员姓名',
    'enterprise.request_message': '留言:', 'enterprise.approve': '批准',
    'enterprise.reject': '拒绝',     'enterprise.approved': '申请已批准',
    'enterprise.rejected': '申请已拒绝', 'enterprise.no_requests': '暂无待处理申请',
    'enterprise.operation_failed': '操作失败，请重试',
    'enterprise.invite_title': '邀请成员',
    'enterprise.invite_desc': '输入邮箱邀请新成员加入企业，对方注册时将自动加入。',
    'enterprise.invite_name_label': '姓名（可选）',
    'enterprise.invite_name_placeholder': '成员姓名',
    'enterprise.invite_email_label': '邮箱',
    'enterprise.invite_email_placeholder': '成员邮箱地址',
    'enterprise.send_invite': '发送邀请', 'enterprise.invite_sent': '邀请邮件已发送',
    'enterprise.invite_email_failed': '邀请已创建，但邮件发送失败，邀请链接已复制到剪贴板，请手动转发给对方',
    'enterprise.invite_accepted': '已成功加入企业',
    'enterprise.invite_failed': '邀请失败，请检查邮箱', 'enterprise.invite_cancelled': '邀请已取消',
    'enterprise.no_invites': '暂无待处理的邀请',
    'enterprise.requests_load_failed': '加载申请失败，请刷新重试',
    'enterprise.timezone': '公司时区',
    'enterprise.timezone_desc': '决定预定信息等时间的显示时区。默认为北京时间。',
    'enterprise.upload_logo': '上传公司Logo',
    'enterprise.logo_hint': '支持 JPG/PNG/WebP，推荐正方形，自动压缩至 500KB 以内',
    'enterprise.logo_label': '公司Logo',
    'enterprise.logo_updated': '公司Logo已更新',
    'enterprise.logo_failed': '公司Logo上传失败，请重试'
  });
  Object.assign(translations.en, {
    'enterprise.title': 'Enterprise', 'enterprise.create': 'Create Enterprise',
    'enterprise.name_label': 'Enterprise Name', 'enterprise.name_placeholder': 'Enter enterprise name',
    'enterprise.join': 'Join Enterprise', 'enterprise.invite_code_label': 'Invite Code',
    'enterprise.invite_code_placeholder': 'Enter invite code',
    'enterprise.message_label': 'Message (optional)', 'enterprise.message_placeholder': 'Brief introduction',
    'enterprise.create_btn': 'Create Enterprise', 'enterprise.join_btn': 'Join Enterprise',
    'enterprise.enter_name': 'Please enter enterprise name', 'enterprise.enter_code': 'Please enter invite code',
    'enterprise.created': 'Enterprise created', 'enterprise.create_failed': 'Creation failed',
    'enterprise.join_submitted': 'Application submitted, awaiting admin approval',
    'enterprise.join_failed': 'Application failed',
    'enterprise.info': 'Enterprise Info',
    'enterprise.invite_code_desc': 'Invite code (share to invite colleagues)',
    'enterprise.requests': 'Join Requests',
    'enterprise.request_email': 'Member email', 'enterprise.request_name': 'Member name',
    'enterprise.request_message': 'Message:', 'enterprise.approve': 'Approve',
    'enterprise.reject': 'Reject', 'enterprise.approved': 'Approved',
    'enterprise.rejected': 'Rejected', 'enterprise.no_requests': 'No pending requests',
    'enterprise.operation_failed': 'Operation failed',
    'enterprise.invite_title': 'Invite Members',
    'enterprise.invite_desc': 'Enter email to invite. They will auto-join upon registration.',
    'enterprise.invite_name_label': 'Name (optional)',
    'enterprise.invite_name_placeholder': 'Member name',
    'enterprise.invite_email_label': 'Email',
    'enterprise.invite_email_placeholder': 'Member email address',
    'enterprise.send_invite': 'Send Invite', 'enterprise.invite_sent': 'Invitation email sent',
    'enterprise.invite_email_failed': 'Invitation created, but the email failed to send. Invite link copied to clipboard — please forward it manually.',
    'enterprise.invite_accepted': 'Successfully joined enterprise',
    'enterprise.invite_failed': 'Invite failed', 'enterprise.invite_cancelled': 'Invite cancelled',
    'enterprise.no_invites': 'No pending invites',
    'enterprise.requests_load_failed': 'Failed to load requests',
    'enterprise.timezone': 'Company Timezone',
    'enterprise.timezone_desc': 'Determines the timezone for displaying booking and audit times. Defaults to Beijing Time (Asia/Shanghai).',
    'enterprise.upload_logo': 'Upload Company Logo',
    'enterprise.logo_hint': 'Supports JPG/PNG/WebP, square recommended, auto-compressed under 500KB',
    'enterprise.logo_label': 'Company Logo',
    'enterprise.logo_updated': 'Company Logo updated',
    'enterprise.logo_failed': 'Company Logo upload failed'
  });

  // --- account ---
  Object.assign(translations.zh, {
    'account.title': '账号管理', 'account.personal_info': '个人信息',
    'account.upload_avatar': '上传头像',
    'account.avatar_hint': '支持 JPG/PNG/WebP，自动压缩至 500KB 以内',
    'account.avatar_updated': '头像已更新', 'account.avatar_failed': '头像上传失败，请重试',
    'account.info_updated': '个人信息已更新', 'account.change_pwd': '修改密码',
    'account.current_pwd': '当前密码', 'account.new_pwd': '新密码',
    'account.confirm_pwd': '确认新密码', 'account.change_pwd_btn': '修改密码',
    'account.pwd_all_fields': '请填写所有密码字段',
    'account.pwd_mismatch': '两次输入的新密码不一致',
    'account.pwd_changed': '密码修改成功', 'account.pwd_failed': '密码修改失败，请检查当前密码',
    'account.select_image': '请选择图片文件', 'account.enter_name': '请输入姓名'
  });
  Object.assign(translations.en, {
    'account.title': 'Account', 'account.personal_info': 'Personal Info',
    'account.upload_avatar': 'Upload Avatar',
    'account.avatar_hint': 'Supports JPG/PNG/WebP, auto-compressed to 500KB',
    'account.avatar_updated': 'Avatar updated', 'account.avatar_failed': 'Avatar upload failed',
    'account.info_updated': 'Personal info updated', 'account.change_pwd': 'Change Password',
    'account.current_pwd': 'Current Password', 'account.new_pwd': 'New Password',
    'account.confirm_pwd': 'Confirm New Password', 'account.change_pwd_btn': 'Change Password',
    'account.pwd_all_fields': 'Please fill all password fields',
    'account.pwd_mismatch': "New passwords don't match",
    'account.pwd_changed': 'Password changed', 'account.pwd_failed': 'Password change failed',
    'account.select_image': 'Please select an image file', 'account.enter_name': 'Please enter your name'
  });

  // --- theme ---
  Object.assign(translations.zh, {
    'theme.title': '企业主题色', 'theme.default': '品牌蓝', 'theme.midnight': '午夜',
    'theme.cool_gray': '冷灰', 'theme.warm_gray': '暖灰', 'theme.forest': '森林',
    'theme.ocean': '海洋', 'theme.rose': '玫瑰粉',
    'theme.lavender': '薰衣草', 'theme.sage': '鼠尾草',
    'theme.teal': '青绿', 'theme.settings_saved': '设置已保存',
    'theme.classic_orange': '经典橙', 'theme.sunset': '日落',
    'theme.golden': '金色', 'theme.coral': '珊瑚'
  });
  Object.assign(translations.en, {
    'theme.title': 'Enterprise Theme', 'theme.default': 'Brand Blue', 'theme.midnight': 'Midnight',
    'theme.cool_gray': 'Cool Gray', 'theme.warm_gray': 'Warm Gray', 'theme.forest': 'Forest',
    'theme.ocean': 'Ocean', 'theme.rose': 'Rose',
    'theme.lavender': 'Lavender', 'theme.sage': 'Sage',
    'theme.teal': 'Teal', 'theme.settings_saved': 'Settings saved',
    'theme.classic_orange': 'Classic Orange', 'theme.sunset': 'Sunset',
    'theme.golden': 'Golden', 'theme.coral': 'Coral'
  });

  // --- webhook ---
  Object.assign(translations.zh, {
    'webhook.title': '群机器人通知',
    'webhook.group_desc': '配置群机器人 Webhook URL，排程变更时自动推送通知到群聊。',
    'webhook.dingtalk': '钉钉机器人',
    'webhook.wecom': '企业微信机器人',
    'webhook.feishu': '飞书机器人',
    'webhook.wecom_app_title': '企业微信应用消息',
    'webhook.wecom_app_desc': '配置企业微信自建应用，排程变更时向员工个人推送通知。需在企业微信管理后台创建自建应用并获取以下参数。',
    'webhook.wecom_corp_id': '企业 ID (CorpID)',
    'webhook.wecom_agent_id': '应用 AgentId',
    'webhook.wecom_secret': '应用 Secret',
    'webhook.wecom_sync_btn': '同步企业微信通讯录',
    'webhook.wecom_syncing': '同步中...',
    'webhook.wecom_matched': '已匹配',
    'webhook.wecom_unmatched': '未匹配（需手动关联）',
    'webhook.wecom_sync_done': '企业微信通讯录同步完成',
    'webhook.wecom_sync_fail': '同步失败，请检查企业微信配置'
  });
  Object.assign(translations.en, {
    'webhook.title': 'Group Robot Webhooks',
    'webhook.group_desc': 'Configure robot webhook URLs to push schedule change notifications to group chats.',
    'webhook.dingtalk': 'DingTalk Robot',
    'webhook.wecom': 'WeCom Robot',
    'webhook.feishu': 'Feishu Robot',
    'webhook.wecom_app_title': 'WeCom App Messages',
    'webhook.wecom_app_desc': 'Configure a WeCom self-built app to send personal notifications to employees on schedule changes. Create an app in WeCom admin console to get these parameters.',
    'webhook.wecom_corp_id': 'Corp ID',
    'webhook.wecom_agent_id': 'Agent ID',
    'webhook.wecom_secret': 'App Secret',
    'webhook.wecom_sync_btn': 'Sync WeCom Directory',
    'webhook.wecom_syncing': 'Syncing...',
    'webhook.wecom_matched': 'Matched',
    'webhook.wecom_unmatched': 'Unmatched (manual linking needed)',
    'webhook.wecom_sync_done': 'WeCom directory sync completed',
    'webhook.wecom_sync_fail': 'Sync failed, please check WeCom config'
  });

  Object.assign(translations.zh, {
    'wecom.app_title': '企业微信应用消息',
    'wecom.app_desc': '配置企业微信自建应用，用于同步通讯录并向成员发送排班变更通知。',
    'wecom.corp_id': '企业 ID',
    'wecom.agent_id': 'Agent ID',
    'wecom.app_secret': 'App Secret',
    'wecom.app_secret_placeholder': '请输入企业微信应用 Secret',
    'wecom.department_id': '部门 ID',
    'wecom.sync_contacts': '同步企业微信通讯录',
    'wecom.sync_success': '企业微信同步成功，已匹配',
    'wecom.sync_partial': '同步完成，部分成员未匹配',
    'wecom.sync_failed': '企业微信同步失败，请检查配置',
    'wecom.test_title': '企业微信应用消息测试',
    'wecom.test_desc': '选择一个已绑定企业微信 ID 的员工，并发送不同类型的测试消息。',
    'wecom.test_employee': '测试员工',
    'wecom.test_message_type': '消息类型',
    'wecom.test_type_schedule_created': '排班创建通知',
    'wecom.test_type_schedule_updated': '排班变更通知',
    'wecom.test_type_schedule_deleted': '排班取消通知',
    'wecom.test_type_text_card': '卡片消息',
    'wecom.test_send': '发送测试消息',
    'wecom.test_send_success': '测试消息已发送',
    'wecom.test_send_failed': '测试消息发送失败',
    'wecom.test_select_employee': '请选择接收测试消息的员工',
    'wecom.test_no_matched_employees': '暂无已绑定企业微信的员工，请先同步通讯录'
  });
  Object.assign(translations.en, {
    'wecom.app_title': 'WeCom App Messages',
    'wecom.app_desc': 'Configure a WeCom self-built app for directory sync and schedule change notifications.',
    'wecom.corp_id': 'Corp ID',
    'wecom.agent_id': 'Agent ID',
    'wecom.app_secret': 'App Secret',
    'wecom.app_secret_placeholder': 'Enter WeCom app secret',
    'wecom.department_id': 'Department ID',
    'wecom.sync_contacts': 'Sync WeCom Contacts',
    'wecom.sync_success': 'WeCom sync succeeded, matched members',
    'wecom.sync_partial': 'WeCom sync finished with unmatched members',
    'wecom.sync_failed': 'WeCom sync failed',
    'wecom.test_title': 'WeCom App Message Test',
    'wecom.test_desc': 'Choose an employee with a bound WeCom user ID and send a test message type.',
    'wecom.test_employee': 'Employee',
    'wecom.test_message_type': 'Message Type',
    'wecom.test_type_schedule_created': 'Schedule Created Notification',
    'wecom.test_type_schedule_updated': 'Schedule Updated Notification',
    'wecom.test_type_schedule_deleted': 'Schedule Cancelled Notification',
    'wecom.test_type_text_card': 'Text Card Message',
    'wecom.test_send': 'Send Test Message',
    'wecom.test_send_success': 'Test message sent successfully',
    'wecom.test_send_failed': 'Failed to send test message',
    'wecom.test_select_employee': 'Please choose an employee to receive the test message',
    'wecom.test_no_matched_employees': 'No employees with a bound WeCom user ID yet. Please sync contacts first'
  });

  // --- misc dynamic (settings / account toasts) ---
  Object.assign(translations.zh, {
    'enterprise.logo_too_large': '选择的Logo图片大小不能超过 3MB',
    'account.avatar_too_large': '选择的头像图片大小不能超过 3MB',
    'timesheets.unknown_project': '未知项目'
  });
  Object.assign(translations.en, {
    'enterprise.logo_too_large': 'Selected logo image must not exceed 3MB',
    'account.avatar_too_large': 'Selected avatar image must not exceed 3MB',
    'timesheets.unknown_project': 'Unknown Project'
  });

  // --- schedule tooltips / scope selector / load errors ---
  Object.assign(translations.zh, {
    'schedule.work_scope': '工作范围',
    'schedule.hours_label': '工时',
    'schedule.load_failed': '加载排程数据失败',
    'schedule.unknown_error': '未知错误',
    'schedule.no_scope_option': '-- 无特定工作范围 --'
  });
  Object.assign(translations.en, {
    'schedule.work_scope': 'Work Scope',
    'schedule.hours_label': 'Hours',
    'schedule.load_failed': 'Failed to load schedule data',
    'schedule.unknown_error': 'Unknown error',
    'schedule.no_scope_option': '-- No specific work scope --'
  });

  // --- manage: resource avatar & project work scopes ---
  Object.assign(translations.zh, {
    'common.add_failed': '添加失败',
    'manage.upload_avatar': '上传头像',
    'manage.avatar_hint': '支持 500KB 以内图片',
    'manage.res_avatar_too_large': '选择的头像图片大小不能超过 3MB',
    'manage.no_scopes': '暂无工作范围，请在下方添加',
    'manage.scope_name_empty': '名称不能为空',
    'manage.scope_updated': '修改成功',
    'manage.scope_delete_confirm': '删除此工作范围？',
    'manage.scope_delete_effect': '相关排班和工时会保留，但不再关联到这个范围。',
    'manage.scope_deleted': '删除成功',
    'manage.scopes_title': '工作范围 (Work Scopes)',
    'manage.new_scope_placeholder': '新增工作范围名称，如：前端开发',
    'manage.add_btn': '添加',
    'manage.scope_name_required': '请输入工作范围名称',
    'manage.scope_added': '添加成功'
  });
  Object.assign(translations.en, {
    'common.add_failed': 'Add failed',
    'manage.upload_avatar': 'Upload Avatar',
    'manage.avatar_hint': 'Image up to 500KB',
    'manage.res_avatar_too_large': 'Selected avatar image must not exceed 3MB',
    'manage.no_scopes': 'No work scopes yet — add one below',
    'manage.scope_name_empty': 'Name cannot be empty',
    'manage.scope_updated': 'Updated successfully',
    'manage.scope_delete_confirm': 'Delete this work scope?',
    'manage.scope_delete_effect': 'Its bookings and timesheets are kept but no longer linked to a scope.',
    'manage.scope_deleted': 'Deleted successfully',
    'manage.scopes_title': 'Work Scopes',
    'manage.new_scope_placeholder': 'New scope name, e.g. Frontend Development',
    'manage.add_btn': 'Add',
    'manage.scope_name_required': 'Please enter a work scope name',
    'manage.scope_added': 'Added successfully'
  });

  // --- logout & status ---
  Object.assign(translations.zh, {
    'logout.title': '退出登录', 'logout.desc': '退出当前账号，返回登录页面。',
    'logout.btn': '退出登录',
    'status.not_linked': '未绑定', 'status.pending_register': '· 待注册'
  });
  Object.assign(translations.en, {
    'logout.title': 'Logout', 'logout.desc': 'Sign out and return to login page.',
    'logout.btn': 'Logout',
    'status.not_linked': 'Not linked', 'status.pending_register': '· Pending'
  });

  // --- app title / weekdays / overload & conflict dialogs ---
  Object.assign(translations.zh, {
    'app.title': '神马排班CrewBoard',
    'schedule.weekdays_sun_first': '周日,周一,周二,周三,周四,周五,周六',
    'schedule.weekdays_mon_first': '一,二,三,四,五,六,日',
    'schedule.overload_line': '{date}：{projected}h / 产能 {capacity}h（超出 {over}h）',
    'schedule.overload_more': '…共 {count} 天超出',
    'schedule.conflict_force_ok': '仍要安排',
    'schedule.conflict_force_title': '与休假冲突，仍要安排吗？',
    'schedule.conflict_more': '…共 {count} 项'
  });
  Object.assign(translations.en, {
    'app.title': 'CrewBoard',
    'schedule.weekdays_sun_first': 'Sun,Mon,Tue,Wed,Thu,Fri,Sat',
    'schedule.weekdays_mon_first': 'Mo,Tu,We,Th,Fr,Sa,Su',
    'schedule.overload_line': '{date}: {projected}h / capacity {capacity}h ({over}h over)',
    'schedule.overload_more': '…{count} days over in total',
    'schedule.conflict_force_ok': 'Book anyway',
    'schedule.conflict_force_title': 'This overlaps with leave. Book anyway?',
    'schedule.conflict_more': '…{count} conflicts in total'
  });

  // --- enterprise audit log section ---
  Object.assign(translations.zh, {
    'enterprise.audit_title': '操作审计',
    'enterprise.audit_desc': '最近的排程与资源变更记录（仅管理员可见）',
    'enterprise.audit_empty': '暂无审计记录',
    'enterprise.audit_col_time': '时间',
    'enterprise.audit_col_user': '操作人',
    'enterprise.audit_col_action': '动作',
    'enterprise.audit_col_details': '详情',
    'audit.action.booking_create': '创建排程',
    'audit.action.booking_update': '更新排程',
    'audit.action.booking_delete': '删除排程',
    'audit.action.leave_create': '登记休假',
    'audit.action.leave_delete': '删除休假',
    'audit.action.resource_create': '添加人员',
    'audit.action.resource_update': '更新人员',
    'audit.action.resource_archive': '存档人员',
    'audit.action.resource_unarchive': '重新启用人员',
    'audit.action.resource_delete': '删除人员'
  });
  Object.assign(translations.en, {
    'enterprise.audit_title': 'Audit Log',
    'enterprise.audit_desc': 'Recent schedule and resource changes (visible to admins only)',
    'enterprise.audit_empty': 'No audit records yet',
    'enterprise.audit_col_time': 'Time',
    'enterprise.audit_col_user': 'Operator',
    'enterprise.audit_col_action': 'Action',
    'enterprise.audit_col_details': 'Details',
    'audit.action.booking_create': 'Created booking',
    'audit.action.booking_update': 'Updated booking',
    'audit.action.booking_delete': 'Deleted booking',
    'audit.action.leave_create': 'Recorded leave',
    'audit.action.leave_delete': 'Deleted leave',
    'audit.action.resource_create': 'Added resource',
    'audit.action.resource_update': 'Updated resource',
    'audit.action.resource_archive': 'Archived resource',
    'audit.action.resource_unarchive': 'Reactivated resource',
    'audit.action.resource_delete': 'Deleted resource'
  });

  // --- wecom secret placeholder / timezone city names ---
  Object.assign(translations.zh, {
    'wecom.secret_configured': '••••••••（已配置，留空则保持不变）',
    'enterprise.tz_city.shanghai': '北京',
    'enterprise.tz_city.tokyo': '东京',
    'enterprise.tz_city.london': '伦敦',
    'enterprise.tz_city.new_york': '纽约',
    'enterprise.tz_city.los_angeles': '洛杉矶'
  });
  Object.assign(translations.en, {
    'wecom.secret_configured': '•••••••• (configured — leave blank to keep)',
    'enterprise.tz_city.shanghai': 'Beijing',
    'enterprise.tz_city.tokyo': 'Tokyo',
    'enterprise.tz_city.london': 'London',
    'enterprise.tz_city.new_york': 'New York',
    'enterprise.tz_city.los_angeles': 'Los Angeles'
  });

  Object.assign(translations.zh, {
    'common.skip_content': '跳到主要内容',
    'common.previous_week': '上一周',
    'common.next_week': '下一周',
    'common.previous_month': '上个月',
    'common.next_month': '下个月',
    'common.start_date': '开始日期',
    'common.end_date': '结束日期',
    'common.retry': '重试',
    'common.remove_item': '移除 {name}',
    'common.scroll_table': '左右滑动查看完整表格，首列保持固定',
    'timesheets.cell_label': '{project}，{date}，工时（小时）',
    'timesheets.notes_label': '{project}，{date}，备注',
    'reports.type': '报表类型',
    'reports.loading_charts': '数据已加载，正在加载图表…',
    'reports.charts_unavailable': '图表暂时无法加载，您仍可查看下方数据或导出报表。',
    'reports.invalid_range': '结束日期不能早于开始日期'
  });
  Object.assign(translations.en, {
    'common.skip_content': 'Skip to main content',
    'common.previous_week': 'Previous week',
    'common.next_week': 'Next week',
    'common.previous_month': 'Previous month',
    'common.next_month': 'Next month',
    'common.start_date': 'Start date',
    'common.end_date': 'End date',
    'common.retry': 'Retry',
    'common.remove_item': 'Remove {name}',
    'common.scroll_table': 'Scroll horizontally to see all columns. The first column stays fixed.',
    'timesheets.cell_label': '{project}, {date}, hours worked',
    'timesheets.notes_label': '{project}, {date}, notes',
    'reports.type': 'Report type',
    'reports.loading_charts': 'Data loaded. Loading charts…',
    'reports.charts_unavailable': 'Charts are unavailable. You can still view the data below or export the report.',
    'reports.invalid_range': 'End date must be on or after start date'
  });

  // ==================== Utility Functions ====================

  function getLang() {
    try {
      var stored = localStorage.getItem('crewboard_lang');
      if (stored === 'zh' || stored === 'en') return stored;
    } catch (e) {}
    var nav = (navigator.language || navigator.userLanguage || '').toLowerCase();
    return nav.startsWith('zh') ? 'zh' : (nav.startsWith('en') ? 'en' : 'zh');
  }

  function setLang(lang) {
    if (lang !== 'zh' && lang !== 'en') return;
    try { localStorage.setItem('crewboard_lang', lang); } catch (e) {}
    applyI18n();
  }

  function t(key, params) {
    var lang = getLang();
    var str;
    // Note: use hasOwnProperty — an explicit '' translation is valid
    // (e.g. EN renders dates without 年/月/日 suffixes) and must NOT
    // fall back to Chinese.
    if (Object.prototype.hasOwnProperty.call(translations[lang], key)) {
      str = translations[lang][key];
    } else if (Object.prototype.hasOwnProperty.call(translations.zh, key)) {
      str = translations.zh[key];
    } else {
      str = key;
    }
    if (params && str) {
      Object.keys(params).forEach(function (k) {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), params[k]);
      });
    }
    return str;
  }

  /**
   * Set translated text on an element WITHOUT destroying child elements.
   * Elements like <button><svg/>账号管理</button> or
   * <label>手机号 <span class="label-optional">选填</span></label> keep their
   * icons/badges: only the first non-empty text node is replaced (surrounding
   * whitespace preserved). Plain-text elements use textContent as before.
   */
  function setI18nText(el, text) {
    if (el.children && el.children.length > 0) {
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && n.nodeValue.trim() !== '') {
          var lead = n.nodeValue.match(/^\s*/)[0];
          var trail = n.nodeValue.match(/\s*$/)[0];
          n.nodeValue = lead + text + trail;
          return;
        }
      }
      el.appendChild(document.createTextNode(text));
      return;
    }
    el.textContent = text;
  }

  function applyI18n() {
    var els = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) {
      var key = els[i].getAttribute('data-i18n');
      if (key) setI18nText(els[i], t(key));
    }
    var phs = document.querySelectorAll('[data-i18n-placeholder]');
    for (var j = 0; j < phs.length; j++) {
      var pk = phs[j].getAttribute('data-i18n-placeholder');
      if (pk) phs[j].setAttribute('placeholder', t(pk));
    }
    var titles = document.querySelectorAll('[data-i18n-title]');
    for (var k = 0; k < titles.length; k++) {
      var tk = titles[k].getAttribute('data-i18n-title');
      if (tk) titles[k].setAttribute('title', t(tk));
    }
    // Icon-only controls (search boxes, close buttons) carry no visible text,
    // so their accessible name has to be translated too.
    var ariaLabels = document.querySelectorAll('[data-i18n-aria-label]');
    for (var a = 0; a < ariaLabels.length; a++) {
      var ak = ariaLabels[a].getAttribute('data-i18n-aria-label');
      if (ak) ariaLabels[a].setAttribute('aria-label', t(ak));
    }
    var htmls = document.querySelectorAll('[data-i18n-html]');
    for (var m = 0; m < htmls.length; m++) {
      var hk = htmls[m].getAttribute('data-i18n-html');
      if (hk) htmls[m].innerHTML = t(hk);
    }
    // Keep <title> and <html lang> in sync with the active language
    try {
      document.title = t('app.title');
      document.documentElement.setAttribute('lang', getLang() === 'zh' ? 'zh-CN' : 'en');
    } catch (e) {}
  }

  // Export to window
  window.translations = translations;
  window.t = t;
  window.setLang = setLang;
  window.getLang = getLang;
  window.applyI18n = applyI18n;
})();

/* 台账表结构（开发期由 _work/gen_schema.py 从云端 schema 生成，运行期只读本文件）。
   用途：导入器按表名/列名/列类型做归一化与校验；页面用同一份定义做字段标签。 */
(function (root) {
"use strict";
const SCHEMA = {
 "tables": [
  {
   "id": 2,
   "name": "分部工作任务",
   "aliases": [],
   "records": 2,
   "fields": [
    {
     "name": "任务描述",
     "type": "text"
    },
    {
     "name": "完成期限",
     "type": "date"
    },
    {
     "name": "执行人",
     "type": "text"
    },
    {
     "name": "任务进度",
     "type": "text"
    },
    {
     "name": "发起日期",
     "type": "date"
    },
    {
     "name": "任务来源",
     "type": "text"
    },
    {
     "name": "附件",
     "type": "file"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "工作记录",
     "type": "text"
    },
    {
     "name": "重复任务",
     "type": "text"
    },
    {
     "name": "间隔天数",
     "type": "num"
    }
   ],
   "required": []
  },
  {
   "id": 4,
   "name": "人员基础信息",
   "aliases": [],
   "records": 123,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "所属班组",
     "type": "text"
    },
    {
     "name": "政治面貌",
     "type": "text"
    },
    {
     "name": "运行情况",
     "type": "text"
    },
    {
     "name": "考核积分",
     "type": "text"
    },
    {
     "name": "籍贯",
     "type": "text"
    },
    {
     "name": "出生日期",
     "type": "date"
    },
    {
     "name": "年龄",
     "type": "text"
    },
    {
     "name": "总经历时间",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "英语等级",
     "type": "text"
    },
    {
     "name": "英语到期日期",
     "type": "date"
    },
    {
     "name": "复训基准月1",
     "type": "num"
    },
    {
     "name": "复训基准月2",
     "type": "num"
    },
    {
     "name": "RNP资质",
     "type": "text"
    },
    {
     "name": "三类资质",
     "type": "text"
    },
    {
     "name": "昆明机场",
     "type": "text"
    },
    {
     "name": "大连机场",
     "type": "text"
    },
    {
     "name": "FBOP",
     "type": "text"
    },
    {
     "name": "ENEA",
     "type": "text"
    },
    {
     "name": "ESEA",
     "type": "text"
    },
    {
     "name": "RNEA",
     "type": "text"
    },
    {
     "name": "RSEA",
     "type": "text"
    },
    {
     "name": "班组长",
     "type": "text"
    },
    {
     "name": "小组",
     "type": "text"
    },
    {
     "name": "进入南航时间",
     "type": "date"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "修改时间",
     "type": "datetime"
    },
    {
     "name": "A1日期",
     "type": "date"
    },
    {
     "name": "A2日期",
     "type": "date"
    },
    {
     "name": "B类日期",
     "type": "date"
    },
    {
     "name": "C类日期",
     "type": "date"
    },
    {
     "name": "D类日期",
     "type": "date"
    },
    {
     "name": "A类机长日期",
     "type": "date"
    },
    {
     "name": "C类机长日期",
     "type": "date"
    },
    {
     "name": "拟升级",
     "type": "text"
    },
    {
     "name": "工龄",
     "type": "text"
    },
    {
     "name": "报到时间",
     "type": "date"
    },
    {
     "name": "查询数据编号",
     "type": "text"
    }
   ],
   "required": [
    "员工号",
    "姓名",
    "技术等级",
    "所属班组"
   ]
  },
  {
   "id": 15,
   "name": "人员综合信息",
   "aliases": [],
   "records": 111,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "职务",
     "type": "text"
    },
    {
     "name": "身份证号",
     "type": "text"
    },
    {
     "name": "籍   贯",
     "type": "text"
    },
    {
     "name": "出生地",
     "type": "text"
    },
    {
     "name": "民族",
     "type": "text"
    },
    {
     "name": "出生日期",
     "type": "date"
    },
    {
     "name": "工作时间",
     "type": "date"
    },
    {
     "name": "报到时间",
     "type": "date"
    },
    {
     "name": "手机号1",
     "type": "text"
    },
    {
     "name": "手机号2",
     "type": "text"
    },
    {
     "name": "户籍地址",
     "type": "text"
    },
    {
     "name": "现住址",
     "type": "text"
    },
    {
     "name": "入党日期",
     "type": "text"
    },
    {
     "name": "政治面貌",
     "type": "text"
    },
    {
     "name": "大学毕业院校",
     "type": "text"
    },
    {
     "name": "毕业飞行航校",
     "type": "text"
    },
    {
     "name": "学历",
     "type": "text"
    },
    {
     "name": "培训类别",
     "type": "text"
    },
    {
     "name": "生源类型",
     "type": "text"
    },
    {
     "name": "专业",
     "type": "text"
    },
    {
     "name": "执照类型",
     "type": "text"
    },
    {
     "name": "档案号",
     "type": "text"
    },
    {
     "name": "个人兴趣爱好",
     "type": "text"
    },
    {
     "name": "婚姻状况",
     "type": "text"
    },
    {
     "name": "父亲",
     "type": "text"
    },
    {
     "name": "电话2",
     "type": "text"
    },
    {
     "name": "身份证号2",
     "type": "text"
    },
    {
     "name": "工作单位2",
     "type": "text"
    },
    {
     "name": "户籍地址2",
     "type": "text"
    },
    {
     "name": "现住址2",
     "type": "text"
    },
    {
     "name": "母亲",
     "type": "text"
    },
    {
     "name": "电话3",
     "type": "text"
    },
    {
     "name": "身份证号3",
     "type": "text"
    },
    {
     "name": "工作单位3",
     "type": "text"
    },
    {
     "name": "户籍地址3",
     "type": "text"
    },
    {
     "name": "现住址3",
     "type": "text"
    },
    {
     "name": "配偶",
     "type": "text"
    },
    {
     "name": "电话1",
     "type": "text"
    },
    {
     "name": "身份证号1",
     "type": "text"
    },
    {
     "name": "工作单位1",
     "type": "text"
    },
    {
     "name": "户籍地址1",
     "type": "text"
    },
    {
     "name": "现住址1",
     "type": "text"
    },
    {
     "name": "子女1",
     "type": "text"
    },
    {
     "name": "性别1",
     "type": "text"
    },
    {
     "name": "身份证4",
     "type": "text"
    },
    {
     "name": "学校1",
     "type": "text"
    },
    {
     "name": "户籍地址4",
     "type": "text"
    },
    {
     "name": "现住址4",
     "type": "text"
    },
    {
     "name": "子女2",
     "type": "text"
    },
    {
     "name": "性别2",
     "type": "text"
    },
    {
     "name": "身份证5",
     "type": "text"
    },
    {
     "name": "学校2",
     "type": "text"
    },
    {
     "name": "户籍地址42",
     "type": "text"
    },
    {
     "name": "现住址42",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 6,
   "name": "深圳基地总经历",
   "aliases": [
    "基地总经历"
   ],
   "records": 114,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "技术基地",
     "type": "text"
    },
    {
     "name": "注册基地",
     "type": "text"
    },
    {
     "name": "运行基地",
     "type": "text"
    },
    {
     "name": "技术信息",
     "type": "text"
    },
    {
     "name": "实际机型",
     "type": "text"
    },
    {
     "name": "运行资格",
     "type": "text"
    },
    {
     "name": "总经历数时间",
     "type": "text"
    },
    {
     "name": "总起落数",
     "type": "text"
    },
    {
     "name": "检查员资格",
     "type": "text"
    },
    {
     "name": "性别",
     "type": "text"
    },
    {
     "name": "在职状态",
     "type": "text"
    },
    {
     "name": "出生日期",
     "type": "text"
    },
    {
     "name": "国籍",
     "type": "text"
    },
    {
     "name": "政治面貌",
     "type": "text"
    },
    {
     "name": "所属部门",
     "type": "text"
    },
    {
     "name": "行政职务",
     "type": "text"
    },
    {
     "name": "行政级别",
     "type": "text"
    },
    {
     "name": "最后更新人",
     "type": "text"
    },
    {
     "name": "最后更新时间",
     "type": "datetime"
    }
   ],
   "required": [
    "员工号",
    "姓名"
   ]
  },
  {
   "id": 5,
   "name": "分部考核记录",
   "aliases": [],
   "records": 5,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "发生日期",
     "type": "date"
    },
    {
     "name": "事件描述",
     "type": "text"
    },
    {
     "name": "考核依据",
     "type": "text"
    },
    {
     "name": "分值",
     "type": "num"
    },
    {
     "name": "备注",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "分类",
     "type": "text"
    },
    {
     "name": "加减分",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 8,
   "name": "分部整改帮扶记录",
   "aliases": [],
   "records": 1,
   "fields": [
    {
     "name": "问题",
     "type": "text"
    },
    {
     "name": "整改负责人",
     "type": "text"
    },
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "整改措施",
     "type": "text"
    },
    {
     "name": "人员",
     "type": "text"
    },
    {
     "name": "整改情况",
     "type": "text"
    },
    {
     "name": "整改附件",
     "type": "file"
    },
    {
     "name": "是否关闭",
     "type": "text"
    },
    {
     "name": "整改期限",
     "type": "text"
    },
    {
     "name": "四种形态运用（若适用）",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 11,
   "name": "党员发展进度",
   "aliases": [],
   "records": 1,
   "fields": [
    {
     "name": "发展阶段",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "入党申请时间",
     "type": "date"
    },
    {
     "name": "确定为积极分子时间（支委会时间）",
     "type": "date"
    },
    {
     "name": "确定为发展对象时间（支委会时间）",
     "type": "date"
    },
    {
     "name": "吸收为预备党员的时间（党员大会时间）",
     "type": "date"
    },
    {
     "name": "培养人/介绍人1",
     "type": "text"
    },
    {
     "name": "培养人/介绍人2",
     "type": "text"
    },
    {
     "name": "思想汇报",
     "type": "text"
    },
    {
     "name": "考察意见",
     "type": "text"
    },
    {
     "name": "支部意见",
     "type": "text"
    },
    {
     "name": "思想汇报/培养意见月份",
     "type": "text"
    },
    {
     "name": "支部意见月份",
     "type": "text"
    },
    {
     "name": "判断1",
     "type": "text"
    },
    {
     "name": "判断2",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 14,
   "name": "学习记录",
   "aliases": [],
   "records": 34,
   "fields": [
    {
     "name": "序号",
     "type": "text"
    },
    {
     "name": "材料准备",
     "type": "text"
    },
    {
     "name": "主持人",
     "type": "text"
    },
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "时间",
     "type": "text"
    },
    {
     "name": "学习形式",
     "type": "text"
    },
    {
     "name": "学习内容",
     "type": "text"
    },
    {
     "name": "参加人员",
     "type": "text"
    },
    {
     "name": "通知",
     "type": "text"
    },
    {
     "name": "图片和附件",
     "type": "file"
    }
   ],
   "required": []
  },
  {
   "id": 23,
   "name": "谈心谈话统计",
   "aliases": [],
   "records": 0,
   "fields": [
    {
     "name": "员工号",
     "type": "num"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "重点人员",
     "type": "text"
    },
    {
     "name": "谈话记录",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 24,
   "name": "谈心谈话记录",
   "aliases": [],
   "records": 28,
   "fields": [
    {
     "name": "谈话对象",
     "type": "text"
    },
    {
     "name": "谈话适用情形",
     "type": "text"
    },
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "图片和附件",
     "type": "file"
    },
    {
     "name": "谈话人",
     "type": "text"
    },
    {
     "name": "谈话具体原因",
     "type": "text"
    },
    {
     "name": "谈话内容",
     "type": "text"
    },
    {
     "name": "谈话对象表态",
     "type": "text"
    },
    {
     "name": "谈话人职务",
     "type": "text"
    },
    {
     "name": "谈话方式",
     "type": "text"
    },
    {
     "name": "修改人",
     "type": "text"
    },
    {
     "name": "按钮",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 26,
   "name": "检查项目",
   "aliases": [],
   "records": 35,
   "fields": [
    {
     "name": "检查内容",
     "type": "text"
    },
    {
     "name": "检查形式",
     "type": "text"
    },
    {
     "name": "项目来源",
     "type": "text"
    },
    {
     "name": "检查依据",
     "type": "file"
    },
    {
     "name": "检查项目",
     "type": "text"
    },
    {
     "name": "录入人员",
     "type": "text"
    },
    {
     "name": "更新时间",
     "type": "datetime"
    }
   ],
   "required": []
  },
  {
   "id": 27,
   "name": "检查计划",
   "aliases": [],
   "records": 61,
   "fields": [
    {
     "name": "检查日期",
     "type": "date"
    },
    {
     "name": "检查组成员",
     "type": "text"
    },
    {
     "name": "检查形式",
     "type": "text"
    },
    {
     "name": "现场照片",
     "type": "file"
    },
    {
     "name": "完成情况",
     "type": "text"
    },
    {
     "name": "检查内容",
     "type": "text"
    },
    {
     "name": "发现问题",
     "type": "text"
    },
    {
     "name": "涉及人员",
     "type": "text"
    },
    {
     "name": "打印",
     "type": "text"
    },
    {
     "name": "好的方面",
     "type": "text"
    },
    {
     "name": "工作提示",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 29,
   "name": "安全讲评会参会明细",
   "aliases": [],
   "records": 5,
   "fields": [
    {
     "name": "员工号",
     "type": "num"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "2025年1月",
     "type": "text"
    },
    {
     "name": "2025年2月",
     "type": "text"
    },
    {
     "name": "2025年3月",
     "type": "text"
    },
    {
     "name": "2025年4月",
     "type": "text"
    },
    {
     "name": "2025年5月",
     "type": "text"
    },
    {
     "name": "2025年6月",
     "type": "text"
    },
    {
     "name": "半年次数",
     "type": "num"
    },
    {
     "name": "全年次数",
     "type": "num"
    },
    {
     "name": "重点人员",
     "type": "text"
    },
    {
     "name": "2025年7月",
     "type": "text"
    },
    {
     "name": "2025年8月",
     "type": "text"
    },
    {
     "name": "2025年9月",
     "type": "text"
    },
    {
     "name": "2025年10月",
     "type": "text"
    },
    {
     "name": "2025年11月",
     "type": "text"
    },
    {
     "name": "2025年12月",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    }
   ],
   "required": []
  },
  {
   "id": 30,
   "name": "健康信息收集_月度",
   "aliases": [
    "健康信息收集",
    "健康信息收集（月度）"
   ],
   "records": 102,
   "fields": [
    {
     "name": "提交时间",
     "type": "date"
    },
    {
     "name": "填写ID",
     "type": "text"
    },
    {
     "name": "答题时间(秒)",
     "type": "num"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "身高（米）",
     "type": "num"
    },
    {
     "name": "目前体重（KG）",
     "type": "num"
    },
    {
     "name": "血压（低压）",
     "type": "num"
    },
    {
     "name": "血压（高压）",
     "type": "num"
    },
    {
     "name": "月锻炼次数（半小时以上）",
     "type": "num"
    },
    {
     "name": "月饮酒次数",
     "type": "num"
    },
    {
     "name": "日均抽烟数量（支）",
     "type": "num"
    },
    {
     "name": "BMI",
     "type": "text"
    },
    {
     "name": "体重分级",
     "type": "text"
    },
    {
     "name": "填写时间",
     "type": "date"
    }
   ],
   "required": []
  },
  {
   "id": 31,
   "name": "检查情况及FNPT训练",
   "aliases": [
    "检查情况及FNPT训练"
   ],
   "records": 4,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "检查类型",
     "type": "text"
    },
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "结果",
     "type": "text"
    },
    {
     "name": "检查员",
     "type": "text"
    },
    {
     "name": "更新时间",
     "type": "datetime"
    },
    {
     "name": "修改人",
     "type": "text"
    },
    {
     "name": "训练评语",
     "type": "text"
    },
    {
     "name": "提升方向",
     "type": "text"
    },
    {
     "name": "FNPT训练内容",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 32,
   "name": "补充训练统计",
   "aliases": [],
   "records": 3,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "技术信息",
     "type": "text"
    },
    {
     "name": "告警条件",
     "type": "text"
    },
    {
     "name": "关键胜任力",
     "type": "text"
    },
    {
     "name": "告警训练记录",
     "type": "text"
    },
    {
     "name": "补充训练截止日期",
     "type": "text"
    },
    {
     "name": "告警状态",
     "type": "text"
    },
    {
     "name": "补充训练情况",
     "type": "text"
    },
    {
     "name": "告警时间",
     "type": "text"
    },
    {
     "name": "所属分部",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 33,
   "name": "针对性训练统计",
   "aliases": [],
   "records": 1,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "技术信息",
     "type": "text"
    },
    {
     "name": "告警条件",
     "type": "text"
    },
    {
     "name": "关键胜任力",
     "type": "text"
    },
    {
     "name": "告警训练记录1",
     "type": "text"
    },
    {
     "name": "告警训练记录2",
     "type": "date"
    },
    {
     "name": "所属分部",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "最后修改人",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 34,
   "name": "A1副驾驶资质监控",
   "aliases": [],
   "records": 6,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "上次复训检查日期",
     "type": "date"
    },
    {
     "name": "A1资质生效日期",
     "type": "date"
    },
    {
     "name": "A1已用天数",
     "type": "text"
    },
    {
     "name": "100小时已积累时间",
     "type": "num"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "转升A2不通过次数",
     "type": "num"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "120天剩余天数",
     "type": "text"
    },
    {
     "name": "100小时满足",
     "type": "text"
    },
    {
     "name": "100小时到期日期",
     "type": "text"
    },
    {
     "name": "本场完成日期",
     "type": "date"
    },
    {
     "name": "上座检查不通过次数",
     "type": "num"
    },
    {
     "name": "跟班2个航段",
     "type": "text"
    },
    {
     "name": "总经历时间",
     "type": "text"
    },
    {
     "name": "备注",
     "type": "text"
    },
    {
     "name": "总起落数",
     "type": "text"
    },
    {
     "name": "航线25小时经历",
     "type": "num"
    },
    {
     "name": "带飞教员",
     "type": "text"
    }
   ],
   "required": [
    "姓名",
    "A1资质生效日期"
   ]
  },
  {
   "id": 35,
   "name": "A2副驾驶资质监控",
   "aliases": [],
   "records": 23,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "A2生效日期",
     "type": "date"
    },
    {
     "name": "已用天数",
     "type": "text"
    },
    {
     "name": "转B积累起落数",
     "type": "num"
    },
    {
     "name": "是否完成报务培训",
     "type": "text"
    },
    {
     "name": "是否完成一体化培训",
     "type": "text"
    },
    {
     "name": "超期剩余天数",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "总经历时间",
     "type": "text"
    },
    {
     "name": "总起落数",
     "type": "num"
    },
    {
     "name": "国际报务资格",
     "type": "text"
    },
    {
     "name": "是否重点带飞",
     "type": "bool"
    },
    {
     "name": "带飞教员",
     "type": "text"
    }
   ],
   "required": [
    "姓名",
    "A2生效日期"
   ]
  },
  {
   "id": 67,
   "name": "B类副驾驶监控",
   "aliases": [],
   "records": 18,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "B类生效日期",
     "type": "date"
    },
    {
     "name": "总经历时间",
     "type": "text"
    },
    {
     "name": "副驾驶类别",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "已用天数",
     "type": "text"
    },
    {
     "name": "超期/剩余天数",
     "type": "text"
    },
    {
     "name": "转C/D积累起落数",
     "type": "num"
    },
    {
     "name": "是否完成一体化培训",
     "type": "text"
    },
    {
     "name": "带飞教员",
     "type": "text"
    },
    {
     "name": "国际报务资格",
     "type": "text"
    },
    {
     "name": "是否重点带飞",
     "type": "bool"
    }
   ],
   "required": [
    "姓名",
    "B类生效日期"
   ]
  },
  {
   "id": 36,
   "name": "C D类副驾驶监控",
   "aliases": [
    "C类副驾驶监控",
    "CD类副驾驶监控",
    "C、D类副驾驶监控"
   ],
   "records": 20,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "A1生效日期",
     "type": "date"
    },
    {
     "name": "总经历时间",
     "type": "text"
    },
    {
     "name": "副驾驶类别",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "已用天数",
     "type": "text"
    },
    {
     "name": "超期/剩余天数",
     "type": "text"
    },
    {
     "name": "备注",
     "type": "text"
    },
    {
     "name": "转D积累起落数",
     "type": "num"
    },
    {
     "name": "C类生效日期",
     "type": "date"
    },
    {
     "name": "是否完成一体化培训",
     "type": "text"
    },
    {
     "name": "是否重点带飞",
     "type": "bool"
    },
    {
     "name": "带飞教员",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 37,
   "name": "机长A转C",
   "aliases": [],
   "records": 6,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "二检通过日期",
     "type": "text"
    },
    {
     "name": "180天到期日期",
     "type": "text"
    },
    {
     "name": "剩余天数",
     "type": "text"
    },
    {
     "name": "A类机长聘任日期",
     "type": "date"
    },
    {
     "name": "A转C评估日期",
     "type": "date"
    },
    {
     "name": "A类机长时间",
     "type": "num"
    },
    {
     "name": "A类机长起落",
     "type": "num"
    },
    {
     "name": "检查结论",
     "type": "text"
    },
    {
     "name": "情况备注",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    }
   ],
   "required": [
    "姓名",
    "二检通过日期"
   ]
  },
  {
   "id": 38,
   "name": "左座人员监控",
   "aliases": [],
   "records": 4,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "模拟机通过日期",
     "type": "date"
    },
    {
     "name": "本场通过日期",
     "type": "date"
    },
    {
     "name": "左座开始日期",
     "type": "date"
    },
    {
     "name": "左座已飞天数",
     "type": "text"
    },
    {
     "name": "左座累计时间",
     "type": "num"
    },
    {
     "name": "左座累计起落",
     "type": "num"
    },
    {
     "name": "检查类型",
     "type": "text"
    },
    {
     "name": "检查日期",
     "type": "date"
    },
    {
     "name": "检查结果",
     "type": "text"
    },
    {
     "name": "剩余时间",
     "type": "text"
    },
    {
     "name": "剩余起落",
     "type": "text"
    },
    {
     "name": "机长答辩日期",
     "type": "date"
    },
    {
     "name": "答辩情况",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "最后修改人",
     "type": "text"
    }
   ],
   "required": [
    "姓名"
   ]
  },
  {
   "id": 39,
   "name": "拟升级人员监控",
   "aliases": [],
   "records": 16,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "总时间",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "升级次数",
     "type": "num"
    },
    {
     "name": "最近一次升级检查日期",
     "type": "date"
    },
    {
     "name": "已补充时间",
     "type": "num"
    },
    {
     "name": "已补充起落",
     "type": "num"
    },
    {
     "name": "还需补充时间",
     "type": "text"
    },
    {
     "name": "还需补充起落数",
     "type": "text"
    },
    {
     "name": "情况备注",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "模拟机",
     "type": "text"
    },
    {
     "name": "本场训练",
     "type": "text"
    },
    {
     "name": "模拟机日期",
     "type": "date"
    },
    {
     "name": "本场训练通过日期",
     "type": "date"
    },
    {
     "name": "不通过情况",
     "type": "text"
    },
    {
     "name": "备注",
     "type": "text"
    }
   ],
   "required": [
    "姓名"
   ]
  },
  {
   "id": 43,
   "name": "ESMS反馈",
   "aliases": [],
   "records": 3,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "图片和附件",
     "type": "file"
    },
    {
     "name": "原因",
     "type": "text"
    },
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "四种形态应用",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    }
   ],
   "required": []
  },
  {
   "id": 44,
   "name": "低空偏差统计",
   "aliases": [],
   "records": 1,
   "fields": [
    {
     "name": "等级",
     "type": "text"
    },
    {
     "name": "事件名称",
     "type": "text"
    },
    {
     "name": "峰值",
     "type": "num"
    },
    {
     "name": "航班号",
     "type": "text"
    },
    {
     "name": "起飞机场",
     "type": "text"
    },
    {
     "name": "到达机场",
     "type": "text"
    },
    {
     "name": "机尾号",
     "type": "text"
    },
    {
     "name": "操纵",
     "type": "text"
    },
    {
     "name": "左座",
     "type": "text"
    },
    {
     "name": "右座",
     "type": "text"
    },
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "备注",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 46,
   "name": "重点人员管控",
   "aliases": [],
   "records": 18,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "进入时间",
     "type": "date"
    },
    {
     "name": "符合情形",
     "type": "text"
    },
    {
     "name": "最早退出时间",
     "type": "text"
    },
    {
     "name": "具体原因",
     "type": "text"
    },
    {
     "name": "管控措施",
     "type": "text"
    },
    {
     "name": "管控记录",
     "type": "text"
    },
    {
     "name": "附件",
     "type": "file"
    },
    {
     "name": "退出评估",
     "type": "text"
    },
    {
     "name": "退出时间",
     "type": "date"
    },
    {
     "name": "关注级别",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "谈心谈话情况",
     "type": "text"
    },
    {
     "name": "标记",
     "type": "text"
    },
    {
     "name": "关注类别",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 47,
   "name": "学员跟踪表",
   "aliases": [],
   "records": 8,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "num"
    },
    {
     "name": "联系方式",
     "type": "text"
    },
    {
     "name": "所在位置",
     "type": "text"
    },
    {
     "name": "是否有登机牌（是/否）",
     "type": "text"
    },
    {
     "name": "备注（如有特殊情况请备注）例如体检应急",
     "type": "text"
    },
    {
     "name": "是否居家",
     "type": "text"
    },
    {
     "name": "训练阶段",
     "type": "text"
    },
    {
     "name": "训练进度",
     "type": "text"
    },
    {
     "name": "最后修改人",
     "type": "text"
    },
    {
     "name": "最后修改时间",
     "type": "datetime"
    },
    {
     "name": "开始日期",
     "type": "date"
    },
    {
     "name": "结束日期",
     "type": "date"
    }
   ],
   "required": []
  },
  {
   "id": 51,
   "name": "考核细则",
   "aliases": [],
   "records": 40,
   "fields": [
    {
     "name": "细则",
     "type": "text"
    },
    {
     "name": "分值",
     "type": "text"
    },
    {
     "name": "分类",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 55,
   "name": "休假管理（待修改）",
   "aliases": [
    "休假管理"
   ],
   "records": 1,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "出生年月",
     "type": "text"
    },
    {
     "name": "进入南航时间",
     "type": "text"
    },
    {
     "name": "12月底小时数",
     "type": "text"
    },
    {
     "name": "工龄积分",
     "type": "text"
    },
    {
     "name": "夫妻异地",
     "type": "num"
    },
    {
     "name": "未成年子女异地",
     "type": "text"
    },
    {
     "name": "考核调整",
     "type": "text"
    },
    {
     "name": "总分",
     "type": "text"
    },
    {
     "name": "病假3月以上",
     "type": "text"
    },
    {
     "name": "年休假",
     "type": "text"
    },
    {
     "name": "全勤假",
     "type": "num"
    },
    {
     "name": "疗养假",
     "type": "text"
    },
    {
     "name": "合计",
     "type": "text"
    },
    {
     "name": "已选假",
     "type": "num"
    },
    {
     "name": "已上报",
     "type": "num"
    },
    {
     "name": "目前技术等级",
     "type": "text"
    },
    {
     "name": "休假分类",
     "type": "text"
    },
    {
     "name": "技术等级分",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 56,
   "name": "实力等级休假积分",
   "aliases": [],
   "records": 16,
   "fields": [
    {
     "name": "实力等级",
     "type": "text"
    },
    {
     "name": "等级分",
     "type": "num"
    },
    {
     "name": "休假分类",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 57,
   "name": "选假表",
   "aliases": [],
   "records": 0,
   "fields": [
    {
     "name": "带队机长1",
     "type": "text"
    },
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "机长限制",
     "type": "text"
    },
    {
     "name": "带队机长2",
     "type": "text"
    },
    {
     "name": "B类及以上副驾驶1",
     "type": "text"
    },
    {
     "name": "B类及以上副驾驶2",
     "type": "text"
    },
    {
     "name": "A类副驾驶1",
     "type": "text"
    },
    {
     "name": "A类副驾驶2",
     "type": "text"
    },
    {
     "name": "A类限制",
     "type": "text"
    },
    {
     "name": "B类限制",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 61,
   "name": "副驾驶拜师",
   "aliases": [],
   "records": 11,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "师父姓名",
     "type": "text"
    },
    {
     "name": "是否征求师父同意",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 58,
   "name": "管理规定",
   "aliases": [],
   "records": 116,
   "fields": [
    {
     "name": "飞行部管理规定",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 63,
   "name": "新进人员运行前记录",
   "aliases": [],
   "records": 1,
   "fields": [
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "技术等级",
     "type": "text"
    },
    {
     "name": "实际完成日期",
     "type": "date"
    },
    {
     "name": "完成情况",
     "type": "text"
    },
    {
     "name": "图片和附件",
     "type": "file"
    },
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "工作内容",
     "type": "text"
    },
    {
     "name": "责任人",
     "type": "text"
    },
    {
     "name": "备注",
     "type": "text"
    },
    {
     "name": "班组长",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 66,
   "name": "人员运行资质梳理表",
   "aliases": [],
   "records": 1,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "换季学习",
     "type": "date"
    },
    {
     "name": "应急训练",
     "type": "date"
    },
    {
     "name": "危险品",
     "type": "date"
    },
    {
     "name": "复训",
     "type": "date"
    },
    {
     "name": "安保培训",
     "type": "date"
    },
    {
     "name": "TRI（仅教员填写）",
     "type": "date"
    },
    {
     "name": "机长年度",
     "type": "date"
    },
    {
     "name": "ICAO4有效期",
     "type": "date"
    },
    {
     "name": "体检合格证有效期",
     "type": "date"
    },
    {
     "name": "CRM完成日期",
     "type": "date"
    },
    {
     "name": "近期经历是否满足（90天3起落）",
     "type": "text"
    },
    {
     "name": "护照有效期",
     "type": "date"
    },
    {
     "name": "录入日期",
     "type": "date"
    },
    {
     "name": "现技术等级",
     "type": "text"
    },
    {
     "name": "机型资格（南航智行显示）",
     "type": "text"
    },
    {
     "name": "备注",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 71,
   "name": "技术绩效考核细则",
   "aliases": [],
   "records": 35,
   "fields": [
    {
     "name": "文本",
     "type": "text"
    },
    {
     "name": "分类",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 74,
   "name": "A1类副驾驶",
   "aliases": [],
   "records": 5,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "进入A1时间",
     "type": "date"
    },
    {
     "name": "进入天数",
     "type": "text"
    },
    {
     "name": "带飞教员",
     "type": "text"
    },
    {
     "name": "总时间",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "总起落数未接管",
     "type": "num"
    },
    {
     "name": "是否有321NEO未接管起落",
     "type": "text"
    },
    {
     "name": "是否满足检查需求",
     "type": "text"
    },
    {
     "name": "预计报检前一周是否报备分部领导",
     "type": "text"
    },
    {
     "name": "首次满足报检条件日期",
     "type": "date"
    },
    {
     "name": "满足报检天数",
     "type": "text"
    },
    {
     "name": "申请检查日期",
     "type": "date"
    },
    {
     "name": "等待检查天数",
     "type": "text"
    },
    {
     "name": "检查日期",
     "type": "date"
    },
    {
     "name": "检查员",
     "type": "text"
    },
    {
     "name": "暂停原因",
     "type": "text"
    },
    {
     "name": "1月经历时间",
     "type": "num"
    },
    {
     "name": "2月经历时间",
     "type": "num"
    },
    {
     "name": "3月经历时间",
     "type": "num"
    },
    {
     "name": "4月经历时间",
     "type": "num"
    },
    {
     "name": "目前状态",
     "type": "text"
    }
   ],
   "required": [
    "姓名",
    "进入A1时间"
   ]
  },
  {
   "id": 76,
   "name": "A2类副驾驶",
   "aliases": [],
   "records": 2,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "进入A2时间",
     "type": "text"
    },
    {
     "name": "进入天数",
     "type": "text"
    },
    {
     "name": "带飞教员",
     "type": "text"
    },
    {
     "name": "总时间",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "是否满足检查需求",
     "type": "text"
    },
    {
     "name": "预计报检前一周是否报备分部领导",
     "type": "text"
    },
    {
     "name": "首次满足报检条件日期",
     "type": "date"
    },
    {
     "name": "满足报检天数",
     "type": "text"
    },
    {
     "name": "申请检查日期",
     "type": "date"
    },
    {
     "name": "等待检查天数",
     "type": "text"
    },
    {
     "name": "检查日期",
     "type": "date"
    },
    {
     "name": "检查员",
     "type": "text"
    },
    {
     "name": "暂停原因",
     "type": "text"
    },
    {
     "name": "4月起落数",
     "type": "num"
    },
    {
     "name": "5月起落数",
     "type": "num"
    },
    {
     "name": "6月起落数",
     "type": "num"
    },
    {
     "name": "7月起落数",
     "type": "num"
    },
    {
     "name": "目前状态",
     "type": "text"
    },
    {
     "name": "重点带飞类型",
     "type": "text"
    },
    {
     "name": "进入绑定带飞时间",
     "type": "date"
    },
    {
     "name": "差起落数",
     "type": "num"
    }
   ],
   "required": [
    "姓名",
    "进入A2时间"
   ]
  },
  {
   "id": 77,
   "name": "B类副驾驶",
   "aliases": [],
   "records": 1,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "进入B类时间",
     "type": "text"
    },
    {
     "name": "进入天数",
     "type": "text"
    },
    {
     "name": "带飞教员",
     "type": "text"
    },
    {
     "name": "总时间",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "是否满足检查需求",
     "type": "text"
    },
    {
     "name": "预计报检前一周是否报备分部领导",
     "type": "text"
    },
    {
     "name": "首次满足报检条件日期",
     "type": "date"
    },
    {
     "name": "满足报检天数",
     "type": "text"
    },
    {
     "name": "申请检查日期",
     "type": "date"
    },
    {
     "name": "等待检查天数",
     "type": "text"
    },
    {
     "name": "检查日期",
     "type": "date"
    },
    {
     "name": "检查员",
     "type": "text"
    },
    {
     "name": "暂停原因",
     "type": "text"
    },
    {
     "name": "26年6月起落数",
     "type": "num"
    },
    {
     "name": "26年7月起落数2",
     "type": "num"
    },
    {
     "name": "26年8月起落数",
     "type": "num"
    },
    {
     "name": "26年9月起落数",
     "type": "num"
    },
    {
     "name": "目前状态",
     "type": "text"
    },
    {
     "name": "重点带飞类型",
     "type": "text"
    },
    {
     "name": "进入绑定带飞时间",
     "type": "date"
    },
    {
     "name": "差起落数",
     "type": "num"
    },
    {
     "name": "26年10月起落数",
     "type": "text"
    },
    {
     "name": "26年11月起落数",
     "type": "text"
    },
    {
     "name": "26年12起落数",
     "type": "text"
    }
   ],
   "required": [
    "姓名",
    "进入B类时间"
   ]
  },
  {
   "id": 78,
   "name": "C类副驾驶",
   "aliases": [],
   "records": 2,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "进入C类时间",
     "type": "text"
    },
    {
     "name": "进入天数",
     "type": "text"
    },
    {
     "name": "带飞教员",
     "type": "text"
    },
    {
     "name": "总时间",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "是否满足检查需求",
     "type": "text"
    },
    {
     "name": "首次满足报检条件日期",
     "type": "date"
    },
    {
     "name": "满足报检天数",
     "type": "text"
    },
    {
     "name": "申请检查日期",
     "type": "date"
    },
    {
     "name": "等待检查天数",
     "type": "text"
    },
    {
     "name": "检查日期",
     "type": "date"
    },
    {
     "name": "26年5月起落数",
     "type": "num"
    },
    {
     "name": "26年6月起落数",
     "type": "num"
    },
    {
     "name": "26年7月起落数",
     "type": "num"
    },
    {
     "name": "26年8月起落数",
     "type": "num"
    },
    {
     "name": "重点带飞类型",
     "type": "text"
    },
    {
     "name": "进入绑定带飞时间",
     "type": "date"
    },
    {
     "name": "差起落数",
     "type": "num"
    },
    {
     "name": "26年9月起落数",
     "type": "text"
    }
   ],
   "required": [
    "姓名",
    "进入C类时间"
   ]
  },
  {
   "id": 79,
   "name": "D类副驾驶",
   "aliases": [],
   "records": 2,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "进入D类时间",
     "type": "date"
    },
    {
     "name": "进入天数",
     "type": "text"
    },
    {
     "name": "带飞教员",
     "type": "text"
    },
    {
     "name": "总时间",
     "type": "text"
    },
    {
     "name": "总起落",
     "type": "text"
    },
    {
     "name": "9月起落数",
     "type": "num"
    },
    {
     "name": "10月起落数",
     "type": "num"
    },
    {
     "name": "11月起落数",
     "type": "num"
    },
    {
     "name": "12月起落数",
     "type": "num"
    },
    {
     "name": "重点带飞类型",
     "type": "text"
    },
    {
     "name": "进入绑定带飞时间",
     "type": "date"
    },
    {
     "name": "差起落数",
     "type": "num"
    },
    {
     "name": "升级次数",
     "type": "num"
    },
    {
     "name": "26年10月",
     "type": "text"
    },
    {
     "name": "26年2月",
     "type": "text"
    },
    {
     "name": "26年3月",
     "type": "text"
    },
    {
     "name": "26年4月",
     "type": "text"
    },
    {
     "name": "26年5月",
     "type": "text"
    },
    {
     "name": "26年7月",
     "type": "text"
    }
   ],
   "required": [
    "姓名",
    "进入D类时间"
   ]
  },
  {
   "id": 82,
   "name": "E类副驾驶",
   "aliases": [],
   "records": 3,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "进入E类时间",
     "type": "date"
    },
    {
     "name": "进入天数",
     "type": "text"
    },
    {
     "name": "带飞教员",
     "type": "text"
    },
    {
     "name": "左坐累计时间",
     "type": "num"
    },
    {
     "name": "左坐累计起落",
     "type": "num"
    },
    {
     "name": "26年7月起落数3",
     "type": "num"
    },
    {
     "name": "26年8月起落数",
     "type": "num"
    },
    {
     "name": "26年9月起落数2",
     "type": "num"
    },
    {
     "name": "26年10月起落数",
     "type": "num"
    },
    {
     "name": "重点带飞类型",
     "type": "text"
    },
    {
     "name": "进入绑定带飞时间",
     "type": "date"
    },
    {
     "name": "26年5月起落数",
     "type": "num"
    },
    {
     "name": "26年6月起落数",
     "type": "text"
    },
    {
     "name": "26年11月起落数",
     "type": "text"
    },
    {
     "name": "26年12月起落数",
     "type": "text"
    }
   ],
   "required": [
    "姓名",
    "进入E类时间"
   ]
  },
  {
   "id": 81,
   "name": "重点带飞名单",
   "aliases": [],
   "records": 18,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "教员等级",
     "type": "text"
    },
    {
     "name": "固定带飞对象1",
     "type": "text"
    },
    {
     "name": "固定带飞对象2",
     "type": "text"
    },
    {
     "name": "固定带飞对象3",
     "type": "text"
    }
   ],
   "required": [
    "姓名"
   ]
  },
  {
   "id": 83,
   "name": "事件复盘",
   "aliases": [],
   "records": 8,
   "fields": [
    {
     "name": "日期",
     "type": "date"
    },
    {
     "name": "航班号",
     "type": "text"
    },
    {
     "name": "事件",
     "type": "text"
    },
    {
     "name": "左座",
     "type": "text"
    },
    {
     "name": "右座",
     "type": "text"
    },
    {
     "name": "观察员",
     "type": "text"
    },
    {
     "name": "事件概述",
     "type": "text"
    },
    {
     "name": "总结复盘（个人）",
     "type": "text"
    },
    {
     "name": "总结复盘（分部）",
     "type": "text"
    },
    {
     "name": "讲评参与人员",
     "type": "text"
    },
    {
     "name": "相关文件",
     "type": "file"
    },
    {
     "name": "文本",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 84,
   "name": "FNPT训练验证统计",
   "aliases": [],
   "records": 122,
   "fields": [
    {
     "name": "姓名",
     "type": "text"
    },
    {
     "name": "员工号",
     "type": "text"
    },
    {
     "name": "记忆项目",
     "type": "text"
    },
    {
     "name": "重大场景演练",
     "type": "text"
    },
    {
     "name": "完成情况",
     "type": "text"
    },
    {
     "name": "完成情况1",
     "type": "text"
    },
    {
     "name": "验证日期",
     "type": "date"
    },
    {
     "name": "验证日期1",
     "type": "date"
    },
    {
     "name": "验证人",
     "type": "text"
    },
    {
     "name": "验证人1",
     "type": "text"
    }
   ],
   "required": []
  },
  {
   "id": 88,
   "name": "数据表",
   "aliases": [
    "数据表1"
   ],
   "records": 16,
   "fields": [
    {
     "name": "文本",
     "type": "text"
    },
    {
     "name": "图片和附件",
     "type": "file"
    }
   ],
   "required": []
  },
  {
   "id": 89,
   "name": "航前检查单时间",
   "aliases": [
    "航前检查时间"
   ],
   "records": 20,
   "fields": [
    {
     "name": "日期",
     "type": "text"
    },
    {
     "name": "3分钟内",
     "type": "num"
    },
    {
     "name": "3至5分钟",
     "type": "num"
    },
    {
     "name": "5至7分钟",
     "type": "num"
    },
    {
     "name": "7至10分钟",
     "type": "num"
    },
    {
     "name": "10分钟以上",
     "type": "num"
    }
   ],
   "required": []
  }
 ],
 "version": "R08-28/2026-11-29",
 "source": "kdocs 深圳飞行五分部",
 "fieldTypeMap": {
  "Date": "date",
  "DateTime": "datetime",
  "Number": "num",
  "Currency": "num",
  "Text": "text",
  "MultiLineText": "text",
  "Phone": "text",
  "Url": "text",
  "Email": "text",
  "SingleSelect": "text",
  "MultipleSelect": "text",
  "Attachment": "file",
  "Contact": "text",
  "CreatedTime": "datetime",
  "LastModifiedTime": "datetime",
  "CreatedBy": "text",
  "LastModifiedBy": "text",
  "Formula": "text",
  "Lookup": "text",
  "AutoNumber": "num",
  "Checkbox": "bool"
 }
};
root.SZSchema = SCHEMA;
if (typeof module !== "undefined" && module.exports) module.exports = SCHEMA;
})(typeof globalThis !== "undefined" ? globalThis : this);

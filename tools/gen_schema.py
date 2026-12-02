# -*- coding: utf-8 -*-
"""由 tools/live-schema.json 生成 web/assets/schema.js（开发期生成，运行期不依赖网络）。"""
import json, os, sys, re
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'live-schema.json')
src = json.load(open(SRC, encoding='utf-8'))
tables = src['tables'] if isinstance(src, dict) and 'tables' in src else src

# 云端字段类型 -> 归一化列类型
TMAP = {
    'Date': 'date', 'DateTime': 'datetime', 'Number': 'num', 'Currency': 'num',
    'Text': 'text', 'MultiLineText': 'text', 'Phone': 'text', 'Url': 'text', 'Email': 'text',
    'SingleSelect': 'text', 'MultipleSelect': 'text', 'Attachment': 'file',
    'Contact': 'text', 'CreatedTime': 'datetime', 'LastModifiedTime': 'datetime',
    'CreatedBy': 'text', 'LastModifiedBy': 'text', 'Formula': 'text', 'Lookup': 'text',
    'AutoNumber': 'num', 'Checkbox': 'bool',
}

# 云端表名 -> 台账标准表名（引擎里用的名字）
NAME_ALIAS = {
    'C D类副驾驶监控': ['C类副驾驶监控', 'CD类副驾驶监控', 'C、D类副驾驶监控'],
    '休假管理（待修改）': ['休假管理'],
    '数据表': ['数据表1'],
    '数据表(2)': ['数据表2'],
    '深圳基地总经历': ['基地总经历'],
    '检查情况及FNPT训练': ['检查情况及FNPT训练'],
    '健康信息收集_月度': ['健康信息收集', '健康信息收集（月度）'],
    '航前检查单时间': ['航前检查时间'],
}

# 引擎需要但可能缺列时补空的表（值：必须存在的列）
REQUIRED = {
    '人员基础信息': ['员工号', '姓名', '技术等级', '所属班组'],
    'A1副驾驶资质监控': ['姓名', 'A1资质生效日期'],
    'A2副驾驶资质监控': ['姓名', 'A2生效日期'],
    'B类副驾驶监控': ['姓名', 'B类生效日期'],
    'C类副驾驶监控': ['姓名'],
    '机长A转C': ['姓名', '二检通过日期'],
    '左座人员监控': ['姓名'],
    '拟升级人员监控': ['姓名'],
    'A1类副驾驶': ['姓名', '进入A1时间'],
    'A2类副驾驶': ['姓名', '进入A2时间'],
    'B类副驾驶': ['姓名', '进入B类时间'],
    'C类副驾驶': ['姓名', '进入C类时间'],
    'D类副驾驶': ['姓名', '进入D类时间'],
    'E类副驾驶': ['姓名', '进入E类时间'],
    '重点带飞名单': ['姓名'],
    '深圳基地总经历': ['员工号', '姓名'],
}

out = []
for t in tables:
    name = t['name']
    fields = []
    for f in t.get('fields', []):
        fields.append({'name': f['n'], 'type': TMAP.get(f.get('t'), 'text')})
    out.append({'id': t.get('id'), 'name': name, 'aliases': NAME_ALIAS.get(name, []),
                'records': t.get('records', 0), 'fields': fields,
                'required': REQUIRED.get(name, [])})

body = json.dumps({'tables': out, 'version': 'R08-28/2026-11-29', 'source': 'kdocs 深圳飞行五分部',
                   'fieldTypeMap': TMAP}, ensure_ascii=False, indent=1)
js = '''/* 台账表结构（开发期由 _work/gen_schema.py 从云端 schema 生成，运行期只读本文件）。
   用途：导入器按表名/列名/列类型做归一化与校验；页面用同一份定义做字段标签。 */
(function (root) {
"use strict";
const SCHEMA = ''' + body + ''';
root.SZSchema = SCHEMA;
if (typeof module !== "undefined" && module.exports) module.exports = SCHEMA;
})(typeof globalThis !== "undefined" ? globalThis : this);
'''
open(os.path.join(ROOT, 'web', 'assets', 'schema.js'), 'w', encoding='utf-8', newline='\n').write(js)
print('tables', len(out), 'fields', sum(len(t['fields']) for t in out), 'bytes', len(js.encode('utf-8')))

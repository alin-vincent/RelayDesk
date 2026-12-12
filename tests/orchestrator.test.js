const test = require('node:test');
const assert = require('node:assert/strict');
const { Orchestrator, PLAN_SCHEMA } = require('../src/orchestrator');
test('plan schema is strict and requires dependency information',()=>{
  assert.equal(PLAN_SCHEMA.additionalProperties,false);
  assert.ok(PLAN_SCHEMA.properties.tasks.items.required.includes('dependsOn'));
  assert.equal(PLAN_SCHEMA.properties.tasks.items.additionalProperties,false);
});
test('desktop plan tool is bounded and does not execute actions',async()=>{
  const orchestrator=new Orchestrator(()=>{});
  const result=await orchestrator.runTool('desktop_plan','organize open windows',[]);
  assert.match(result,/no actions executed/i);
  assert.match(result,/approval/i);
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('desktop_plan'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('desktop_vlm_ocr'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('official_download'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('directory_list'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('directory_search'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('directory_open'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('file_read'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('open_pdf'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('create_cv_pdf'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('generate_email_draft'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('open_system_settings'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('wifi_off'));
  assert.ok(PLAN_SCHEMA.properties.tasks.items.properties.tool.enum.includes('hotspot_on'));
});

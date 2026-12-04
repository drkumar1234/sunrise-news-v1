require('./helpers/register-server-ts.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {parseStoryTypography,storyTextStyle,DEFAULT_TEXT_DESIGNS}=require('../src/lib/story-typography.ts');
const {formatStoryBody}=require('../src/lib/story-body.ts');
test('saved typography maps only supported fonts and bounded properties to shared render styles',()=>{const design={...DEFAULT_TEXT_DESIGNS.headline,font:'suranna',color:'#af1234',align:'center',italic:true};const parsed=parseStoryTypography({headline:design});assert.equal(storyTextStyle(parsed.headline).fontFamily,'"Story Suranna", "Noto Sans Telugu", sans-serif');assert.equal(storyTextStyle(parsed.headline).color,'#af1234');assert.equal(storyTextStyle(parsed.headline).fontSize,'42px');assert.deepEqual(storyTextStyle(),{});for(const patch of [{font:'url(https://bad.test)'},{color:'red;position:fixed'},{size:100000},{lineHeight:0},{letterSpacing:Infinity},{align:'arbitrary'},{backgroundImage:'url(https://bad.test)'}])assert.throws(()=>parseStoryTypography({body:{...DEFAULT_TEXT_DESIGNS.body,...patch}}));});
test('preview, published story and clip body renderer preserves structure while escaping HTML',()=>{const html=formatStoryBody('## తెలుగు శీర్షిక\n\n**బోల్డ్** and *italic*\n- మొదటి అంశం\n- రెండవ అంశం\n> వ్యాఖ్య\n<script>alert(1)</script>');assert.match(html,/<h2>తెలుగు శీర్షిక<\/h2>/);assert.match(html,/<strong/);assert.match(html,/<ul><li>/);assert.match(html,/<blockquote>/);assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));});

test('one allowlisted shape per headline or summary is saved safely and can be removed',()=>{
 const {STORY_SHAPES,storyShapeSource}=require('../src/lib/story-shapes.ts');
 for(const shape of STORY_SHAPES){const design={...DEFAULT_TEXT_DESIGNS.headline,shape:shape.id};const parsed=parseStoryTypography({headline:design,summary:{...DEFAULT_TEXT_DESIGNS.summary,shape:shape.id}});assert.equal(parsed.headline.shape,shape.id);assert.equal(storyTextStyle(parsed.headline).backgroundImage,'url("'+storyShapeSource(shape.id)+'")');assert.equal(storyTextStyle(parsed.headline).backgroundSize,'100% 100%');}
 for(const shape of [['shape-01','shape-02'],'https://bad.test/image.jpg','url(javascript:bad())',null])assert.throws(()=>parseStoryTypography({headline:{...DEFAULT_TEXT_DESIGNS.headline,shape}}));
 assert.throws(()=>parseStoryTypography({body:{...DEFAULT_TEXT_DESIGNS.body,shape:'shape-01'}}));
 const design={...DEFAULT_TEXT_DESIGNS.headline,shape:'shape-01'};design.shape='shape-02';assert.equal(parseStoryTypography({headline:design}).headline.shape,'shape-02');delete design.shape;assert.equal(storyTextStyle(parseStoryTypography({headline:design}).headline).backgroundImage,undefined);
});

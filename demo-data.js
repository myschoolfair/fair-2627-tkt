/* Fictional demonstration records. Never treat them as real student data. */
window.FAIR_PROJECTS = Array.from({length:35},(_,i)=>({
  id:`P${String(i+1).padStart(2,'0')}`,
  number:i+1,
  title:`Project #${String(i+1).padStart(2,'0')} · Details coming soon`,
  categories:[],thumbnail:'',image:'',objectives:[],description:'',students:[],published:false,sample:false
}));
const sampleData = [
  {id:'P01',number:1,title:'AI Waste Sorting Robot',categories:['STEAM','Computing','Science'],
   image:'./assets/project_ai_sorting.webp',thumbnail:'./assets/project_ai_sorting.webp',
   objectives:['Explore how sensors and programmed decisions help sort waste.','Describe how automation supports environmental sustainability.'],
   description:'A demonstration robot detects an object and moves it toward a chosen sorting area. Students explain how sensing, logic and motor control work together.',
   students:[{name:'Sample Student A',grade:'Grade 7'},{name:'Sample Student B',grade:'Grade 7'}],published:true,sample:true},
  {id:'P02',number:2,title:'Smart Flood Warning System',categories:['Science','STEAM','Computing'],
   image:'./assets/project_flood.webp',thumbnail:'./assets/project_flood.webp',
   objectives:['Investigate how a sensor can detect rising water levels.','Demonstrate an automated warning signal.'],
   description:'A water-level sensor triggers a visual and sound alert when water reaches a chosen threshold. Visitors can observe how a simple prototype responds.',
   students:[{name:'Sample Student C',grade:'Grade 6'},{name:'Sample Student D',grade:'Grade 6'}],published:true,sample:true},
  {id:'P03',number:3,title:'Maths Robot Challenge',categories:['Math','Computing','STEAM'],
   image:'./assets/project_math.webp',thumbnail:'./assets/project_math.webp',
   objectives:['Connect mathematical patterns to programming decisions.','Solve number challenges to control an interactive robot.'],
   description:'Visitors solve a sequence of maths puzzles and watch a robot respond. This example illustrates how logic and numerical reasoning can power real-world interactions.',
   students:[{name:'Sample Student E',grade:'Grade 5'}],published:true,sample:true}
];
for(const item of sampleData){window.FAIR_PROJECTS[item.number-1]=item;}
window.FAIR_DEFAULT_SURVEY = [
 {id:'q_overall',title:'How was your overall experience?',type:'rating',required:true,options:[]},
 {id:'q_subject',title:'Which subject interested you most?',type:'select',required:false,options:['Science','STEAM','Computing','Math']},
 {id:'q_highlight',title:'What did you enjoy most?',type:'paragraph',required:false,options:[]},
 {id:'q_improve',title:'What could we improve next time?',type:'paragraph',required:false,options:[]}
];

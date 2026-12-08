(function(){
    "use strict";
    var DATA_KEY="college-library-demo-v1",SESSION_KEY="college-library-demo-session";
    var root=document.getElementById("root"),data,session,currentPage="dashboard",editingId=null,toastTimer;
    var titles={dashboard:"Dashboard",books:"Book Management","book-form":"Book Details",students:"Student Management","student-form":"Student Details",issue:"Issue a Book",returns:"Book Returns",reservations:"Reservations",fines:"Fine Management",history:"Borrowing History",notifications:"Notifications",reports:"Reports",settings:"Library Settings",profile:"My Profile"};
    var navByRole={
      admin:["dashboard","books","students","issue","returns","reservations","fines","history","notifications","reports","settings"],
      librarian:["dashboard","books","students","issue","returns","reservations","fines","history","notifications","reports"],
      student:["dashboard","books","reservations","history","fines","notifications","profile"]
    };
    function today(){return new Date().toISOString().slice(0,10)}
    function addDays(days){var d=new Date();d.setDate(d.getDate()+days);return d.toISOString().slice(0,10)}
    function uid(prefix){return prefix+"_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7)}
    function esc(value){return String(value==null?"":value).replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]})}
    function fmtDate(value){if(!value)return "—";var d=new Date(value+"T00:00:00");return isNaN(d)?"—":d.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"})}
    function money(value){return "$"+Number(value||0).toFixed(2)}
    function roleName(role){return role==="admin"?"Admin":role==="librarian"?"Librarian":"Student"}
    function seed(){
      var users=[
        {id:"u_admin",name:"Library Administrator",username:"admin",studentId:"",email:"admin@library.local",phone:"",password:"admin",role:"admin",active:true},
        {id:"u_librarian",name:"Morgan Lee",username:"librarian",studentId:"",email:"librarian@library.local",phone:"",password:"librarian",role:"librarian",active:true},
        {id:"u_student",name:"Jamie Carter",username:"student",studentId:"STU-1001",email:"student@library.local",phone:"555-0101",password:"student",role:"student",active:true}
      ];
      var books=[
        {id:"b_1",title:"Introduction to Algorithms",author:"Thomas H. Cormen",isbn:"9780262046305",category:"Computer Science",publisher:"MIT Press",year:2022,description:"A comprehensive introduction to the modern study of computer algorithms.",total:4},
        {id:"b_2",title:"The Design of Everyday Things",author:"Don Norman",isbn:"9780465050659",category:"Design",publisher:"Basic Books",year:2013,description:"A practical guide to human-centered design.",total:3},
        {id:"b_3",title:"Clean Code",author:"Robert C. Martin",isbn:"9780132350884",category:"Computer Science",publisher:"Prentice Hall",year:2008,description:"A handbook of agile software craftsmanship.",total:2},
        {id:"b_4",title:"A Brief History of Time",author:"Stephen Hawking",isbn:"9780553380163",category:"Science",publisher:"Bantam",year:1998,description:"An introduction to cosmology and the nature of time.",total:3}
      ];
      return {users:users,books:books,loans:[{id:"l_seed",userId:"u_student",bookId:"b_2",issueDate:addDays(-3),dueDate:addDays(11),returnDate:null,status:"issued"}],reservations:[],notifications:[],settings:{loanDays:14,fineRate:0.5}};
    }
    function save(){try{localStorage.setItem(DATA_KEY,JSON.stringify(data))}catch(e){notify("Could not save changes in this browser. Check available storage and privacy settings.",true)}}
    function load(){
      try{var raw=localStorage.getItem(DATA_KEY);data=raw?JSON.parse(raw):seed();if(!data||!Array.isArray(data.users)||!Array.isArray(data.books))data=seed()}
      catch(e){data=seed();notify("Saved demo data could not be read; a fresh demo dataset was loaded.",true)}
      if(!data.loans)data.loans=[];if(!data.reservations)data.reservations=[];if(!data.notifications)data.notifications=[];if(!data.settings)data.settings={loanDays:14,fineRate:.5};
      var demoAccounts={u_admin:{username:"admin",oldPassword:"admin123",password:"admin"},u_librarian:{username:"librarian",oldPassword:"lib12345",password:"librarian"},u_student:{username:"student",oldPassword:"student123",password:"student"}};
      data.users.forEach(function(account){var defaults=demoAccounts[account.id];if(defaults){account.username=defaults.username;if(!account.password||account.password===defaults.oldPassword)account.password=defaults.password}});
      save();var stored=localStorage.getItem(SESSION_KEY);if(stored){try{session=JSON.parse(stored)}catch(e){session=null}}
      if(session&&!data.users.some(function(u){return u.id===session.userId&&u.active}))session=null;
      updateDueNotifications();render();
    }
    function user(){return session&&data.users.find(function(u){return u.id===session.userId})}
    function isStaff(){return !!user()&&(user().role==="admin"||user().role==="librarian")}
    function canAdmin(){return !!user()&&user().role==="admin"}
    function findBook(id){return data.books.find(function(b){return b.id===id})}
    function findUser(id){return data.users.find(function(u){return u.id===id})}
    function activeLoans(bookId){return data.loans.filter(function(l){return l.status==="issued"&&(!bookId||l.bookId===bookId)})}
    function activeReservations(bookId){return data.reservations.filter(function(r){return r.bookId===bookId&&(r.status==="reserved"||r.status==="ready")})}
    function available(book){return Math.max(0,Number(book.total)-activeLoans(book.id).length-activeReservations(book.id).length)}
    function daysLate(due){return Math.max(0,Math.floor((new Date(today()+"T00:00:00")-new Date(due+"T00:00:00"))/86400000))}
    function fineFor(loan){return daysLate(loan.dueDate)*Number(data.settings.fineRate||0)}
    function notify(message,isError){var old=document.querySelector(".toast");if(old)old.remove();var el=document.createElement("div");el.className="toast";el.textContent=message;if(isError)el.style.background="#923f3f";document.body.appendChild(el);clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.remove()},3600)}
    function pushNotification(userId,type,key,message){if(!data.notifications.some(function(n){return n.key===key}))data.notifications.unshift({id:uid("n"),userId:userId,type:type,key:key,message:message,createdAt:new Date().toISOString(),read:false})}
    function updateDueNotifications(){
      data.loans.forEach(function(l){if(l.status!=="issued")return;var left=Math.ceil((new Date(l.dueDate+"T00:00:00")-new Date(today()+"T00:00:00"))/86400000);if(left>=0&&left<=3){var b=findBook(l.bookId);pushNotification(l.userId,"due","due_"+l.id,"Due "+(left===0?"today":"in "+left+" day"+(left===1?"":"s"))+": "+(b?b.title:"a borrowed book")+" (due "+fmtDate(l.dueDate)+").")}});save();
    }
    function promoteReservation(bookId){
      var b=findBook(bookId),promoted=0;
      if(!b)return false;
      while(available(b)>0){
        var next=data.reservations.filter(function(r){return r.bookId===bookId&&r.status==="waiting"}).sort(function(a,b){return a.createdAt.localeCompare(b.createdAt)})[0];
        if(!next)break;
        next.status="ready";
        pushNotification(next.userId,"reservation","res_"+next.id+"_ready","A copy of "+b.title+" is available for you. Please visit the library.");
        promoted++;
      }
      return promoted>0;
    }
    function badge(text,type){return '<span class="badge '+(type||"")+'">'+esc(text)+'</span>'}
    function stat(label,value,note){return '<div class="stat"><div class="stat-label">'+esc(label)+'</div><div class="stat-value">'+esc(value)+'</div>'+(note?'<div class="stat-note">'+esc(note)+'</div>':"")+"</div>"}
    function button(label,action,id,kind){var attr=id?(action==="navigate"?' data-page="'+esc(id)+'"':' data-id="'+esc(id)+'"'):"";return '<button type="button" class="btn '+(kind||"")+'" data-action="'+action+'"'+attr+'>'+esc(label)+"</button>"}
    function table(headers,rows){if(!rows.length)return '<div class="empty">No records to display.</div>';return '<div class="table-wrap"><table><thead><tr>'+headers.map(function(h){return "<th>"+h+"</th>"}).join("")+'</tr></thead><tbody>'+rows.join("")+"</tbody></table></div>"}
    function showLogin(){root.innerHTML='<div class="login-wrap"><section class="login-card"><div class="brand-mark">▤</div><p class="eyebrow">CAMPUS LIBRARY</p><h1>Library Management System</h1><p class="subtle">Browse books, manage loans and keep track of due dates.</p><form id="login-form"><div class="field"><label for="login-identifier">Username or email</label><input id="login-identifier" name="identifier" type="text" autocomplete="username" required></div><div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div><button class="btn primary" style="width:100%;padding:10px" type="submit">Sign in</button></form><div class="demo-box"><strong>Quick demo sign-in</strong><br>Admin: <code>admin</code> / <code>admin</code><br>Librarian: <code>librarian</code> / <code>librarian</code><br>Student: <code>student</code> / <code>student</code></div><div class="warning"><strong>Demo only:</strong> accounts and data are stored in this browser. This is not secure authentication or a shared database. Do not enter real personal information.</div><p class="subtle" style="text-align:center;margin:18px 0 0">New student? <button type="button" class="btn small" data-action="register">Create a demo account</button></p></section></div>'}
    function render(){
      if(!user()){showLogin();return}
      var u=user(),nav=navByRole[u.role]||[],active=titles[currentPage]?currentPage:"dashboard";
      if(nav.concat(["book-form","student-form"]).indexOf(active)<0)active="dashboard";currentPage=active;
      var pageTitle=u.role==="student"&&active==="books"?"Browse Books":titles[active];
      var links=nav.map(function(key){var label=u.role==="student"&&key==="books"?"Browse Books":titles[key];return '<button class="nav-link '+(active===key?"active":"")+'" data-action="navigate" data-page="'+key+'">'+esc(label)+"</button>"}).join("");
      root.innerHTML='<div class="app"><aside class="sidebar" id="sidebar"><div class="side-brand"><span class="brand-mark">▤</span><span>Campus Library</span></div><div class="nav-label">Workspace</div><nav class="nav-list">'+links+'</nav><div class="sidebar-bottom"><div class="user-info"><strong>'+esc(u.name)+'</strong>'+esc(roleName(u.role))+'</div><button class="btn" style="width:100%" data-action="logout">Sign out</button></div></aside><main class="main"><header class="topbar"><div style="display:flex;align-items:center;gap:12px"><button class="btn mobile-menu" data-action="menu">☰</button><h2>'+esc(pageTitle)+'</h2></div><div class="top-actions"><span>'+esc(roleName(u.role))+'</span><button class="btn small" data-action="navigate" data-page="notifications">Notifications ('+data.notifications.filter(function(n){return n.userId===u.id&&!n.read}).length+')</button></div></header><div class="content">'+renderPage(active)+'</div></main></div>';
    }
    function renderPage(page){
      switch(page){case"dashboard":return dashboard();case"books":return booksPage();case"book-form":return isStaff()?bookForm():deny();case"students":return studentsPage();case"student-form":return isStaff()?studentForm():deny();case"issue":return issuePage();case"returns":return returnsPage();case"reservations":return reservationsPage();case"fines":return finesPage();case"history":return historyPage();case"notifications":return notificationsPage();case"reports":return reportsPage();case"settings":return settingsPage();case"profile":return profilePage();default:return dashboard()}
    }
    function dashboard(){
      var u=user(),loans=u.role==="student"?activeLoans().filter(function(l){return l.userId===u.id}):activeLoans();
      var overdue=loans.filter(function(l){return daysLate(l.dueDate)>0}),pendingFines=data.loans.filter(function(l){return l.returnDate&&l.fineStatus!=="paid"&&l.fineAmount>0&&(u.role!=="student"||l.userId===u.id)}).reduce(function(s,l){return s+Number(l.fineAmount||0)},0);
      var totalBooks=data.books.reduce(function(s,b){return s+Number(b.total)},0),availableBooks=data.books.reduce(function(s,b){return s+available(b)},0);
      var cards=u.role==="student"?[stat("Currently borrowed",loans.length),stat("Upcoming due dates",loans.filter(function(l){return daysLate(l.dueDate)===0&&l.dueDate>=today()}).length),stat("Active reservations",data.reservations.filter(function(r){return r.userId===u.id&&(r.status==="waiting"||r.status==="ready"||r.status==="reserved")}).length),stat("Pending fines",money(pendingFines))]:
        [stat(u.role==="admin"?"Total students":"Total books",u.role==="admin"?data.users.filter(function(x){return x.role==="student"}).length:data.books.length),stat("Available copies",availableBooks),stat("Currently issued",activeLoans().length),stat("Overdue",activeLoans().filter(function(l){return daysLate(l.dueDate)>0}).length)];
      if(u.role==="admin")cards.push(stat("Total librarians",data.users.filter(function(x){return x.role==="librarian"}).length),stat("Inventory copies",totalBooks),stat("Pending fines",money(pendingFines)));
      var recent=data.loans.slice().sort(function(a,b){return b.issueDate.localeCompare(a.issueDate)}).slice(0,5).map(function(l){var b=findBook(l.bookId),p=findUser(l.userId);return "<tr><td>"+esc(b?b.title:"Deleted book")+"</td><td>"+esc(p?p.name:"Unknown")+"</td><td>"+fmtDate(l.issueDate)+"</td><td>"+(l.status==="issued"?badge(daysLate(l.dueDate)>0?"Overdue":"Issued",daysLate(l.dueDate)>0?"red":"blue"):badge("Returned","green"))+"</td></tr>"});
      if(u.role==="student")return '<div class="page-head"><div><h1>Welcome, '+esc(u.name.split(" ")[0])+'</h1><p>Your library account at a glance.</p></div></div><div class="cards">'+cards.join("")+'</div><div class="panel"><div class="panel-head"><h3>Quick actions</h3></div><div class="quick-actions">'+button("Browse books","navigate","books","primary")+button("My borrowing history","navigate","history")+button("View reservations","navigate","reservations")+'</div></div><div class="panel"><h3>My current loans</h3>'+table(["Book","Due date","Days overdue","Status"],loans.map(function(l){var b=findBook(l.bookId),late=daysLate(l.dueDate);return "<tr><td>"+esc(b?b.title:"Deleted book")+"</td><td>"+fmtDate(l.dueDate)+"</td><td>"+(late?late:"—")+"</td><td>"+badge(late?"Overdue":"On loan",late?"red":"green")+"</td></tr>"}))+"</div><div class=\"panel\"><h3>Recent notifications</h3>"+notificationRows(u.id,3)+"</div>";
      var actions=u.role==="librarian"?button("Add book","navigate","books","primary")+button("Issue book","navigate","issue")+button("Record return","navigate","returns")+button("View reports","navigate","reports"):button("Manage books","navigate","books","primary")+button("Manage students","navigate","students")+button("View reports","navigate","reports")+button("System settings","navigate","settings");
      return '<div class="page-head"><div><h1>'+esc(roleName(u.role))+' dashboard</h1><p>Live summary from the records saved in this browser.</p></div></div><div class="cards">'+cards.join("")+'</div><div class="panel"><div class="panel-head"><h3>Quick actions</h3></div><div class="quick-actions">'+actions+'</div></div><div class="panel"><h3>Recent borrowing activity</h3>'+table(["Book","Student","Issue date","Status"],recent)+"</div>";
    }
    function bookRows(list){
      return list.map(function(b){
        var avail=available(b),actions=[];
        if(isStaff())actions.push(button("Edit","edit-book",b.id,"small"));
        if(canAdmin()||user().role==="librarian")actions.push(button("Delete","delete-book",b.id,"small danger"));
        if(user().role==="student"){
          var reservation=data.reservations.find(function(r){return r.bookId===b.id&&r.userId===user().id&&(r.status==="waiting"||r.status==="ready"||r.status==="reserved")});
          actions.push(reservation?badge(reservation.status==="waiting"?"In queue":"Reserved",reservation.status==="waiting"?"amber":"green"):button("Reserve","reserve",b.id,"small primary"));
        }
        return "<tr><td><strong>"+esc(b.title)+"</strong><div class=\"muted\">"+esc(b.publisher||"")+"</div></td><td>"+esc(b.author)+"</td><td>"+esc(b.isbn)+"</td><td>"+esc(b.category)+"</td><td>"+b.total+"</td><td>"+avail+" "+badge(avail?"Available":"Unavailable",avail?"green":"red")+"</td><td><div class=\"actions\">"+actions.join("")+"</div></td></tr>"
      })
    }
    function booksPage(){
      var cats=Array.from(new Set(data.books.map(function(b){return b.category}).filter(Boolean))).sort();
      var add=isStaff()?button("Add book","new-book",null,"primary"):"";
      return '<div class="page-head"><div><h1>Book catalogue</h1><p>Search, check available copies, or reserve a copy to hold it for you.</p></div>'+add+'</div><div class="panel"><div class="filters"><input id="book-search" placeholder="Search catalogue..." aria-label="Search books"><select id="book-category"><option value="">All categories</option>'+cats.map(function(c){return '<option value="'+esc(c)+'">'+esc(c)+"</option>"}).join("")+'</select></div><div id="book-table">'+table(["Book","Author","ISBN","Category","Copies","Availability","Actions"],bookRows(data.books))+"</div></div>";
    }
    function bookForm(){
      var b=editingId&&findBook(editingId),x=b||{title:"",author:"",isbn:"",category:"",publisher:"",year:"",description:"",total:1};
      return '<div class="page-head"><div><h1>'+(b?"Edit book":"Add a book")+'</h1><p>Enter book details. ISBN must be unique.</p></div>'+button("Back to books","navigate","books")+'</div><div class="panel"><form id="book-form"><div class="form-grid">'+field("Title","title",x.title,true)+field("Author","author",x.author,true)+field("ISBN","isbn",x.isbn,true)+field("Category","category",x.category,true)+field("Publisher","publisher",x.publisher)+field("Publication year","year",x.year,"number")+field("Total quantity","total",x.total,"number")+'<div class="field span-two"><label for="description">Description</label><textarea id="description" name="description">'+esc(x.description)+'</textarea></div></div><div class="actions"><button class="btn primary" type="submit">Save book</button><button class="btn" type="button" data-action="navigate" data-page="books">Cancel</button></div></form></div>';
    }
    function field(label,name,value,requiredOrType){var type=typeof requiredOrType==="string"?requiredOrType:"text",required=requiredOrType===true;return '<div class="field"><label for="'+esc(name)+'">'+esc(label)+'</label><input id="'+esc(name)+'" name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+(required?"required":"")+(type==="number"?' min="0"':"")+'></div>'}
    function studentsPage(){
      if(!isStaff())return deny();var list=data.users.filter(function(x){return x.role==="student"});
      return '<div class="page-head"><div><h1>Student accounts</h1><p>View and update registered student contact details.</p></div></div><div class="panel"><div class="filters"><input id="student-search" placeholder="Search name, student ID or email..." aria-label="Search students"></div><div id="student-table">'+studentTable(list)+"</div></div>";
    }
    function studentTable(list){return table(["Name","Student ID","Email","Contact","Status",""],list.map(function(s){return "<tr><td>"+esc(s.name)+"</td><td>"+esc(s.studentId||"—")+"</td><td>"+esc(s.email)+"</td><td>"+esc(s.phone||"—")+"</td><td>"+badge(s.active?"Active":"Inactive",s.active?"green":"red")+"</td><td>"+button("Edit","edit-student",s.id,"small")+"</td></tr>"}))}
    function studentForm(){
      var s=findUser(editingId);if(!s||s.role!=="student")return deny();
      return '<div class="page-head"><div><h1>Update student</h1><p>Student ID and email cannot be changed in this demo.</p></div>'+button("Back to students","navigate","students")+'</div><div class="panel"><form id="student-form"><div class="form-grid">'+field("Full name","name",s.name,true)+field("Student ID","studentId",s.studentId,false)+field("Email","email",s.email,"email")+field("Contact number","phone",s.phone)+ '<div class="field"><label for="active">Account status</label><select name="active" id="active"><option value="true" '+(s.active?"selected":"")+'>Active</option><option value="false" '+(!s.active?"selected":"")+'>Inactive</option></select></div></div><button class="btn primary" type="submit">Save changes</button></form></div>';
    }
    function issuePage(){
      if(!isStaff())return deny();
      var students=data.users.filter(function(x){return x.role==="student"&&x.active});
      var books=data.books.filter(function(b){return available(b)>0||activeReservations(b.id).length>0});
      return '<div class="page-head"><div><h1>Issue a book</h1><p>Issuing decreases available copies. A reserved copy can only be issued to its student. Loan duration: '+Number(data.settings.loanDays)+' days.</p></div></div><div class="panel"><form id="issue-form"><div class="form-grid"><div class="field"><label for="issue-user">Student</label><select id="issue-user" name="userId" required><option value="">Select a student</option>'+students.map(function(s){return '<option value="'+esc(s.id)+'">'+esc(s.name+" — "+s.studentId)+'</option>'}).join("")+'</select></div><div class="field"><label for="issue-book">Book</label><select id="issue-book" name="bookId" required><option value="">Select a book</option>'+books.map(function(b){var held=activeReservations(b.id).length;return '<option value="'+esc(b.id)+'">'+esc(b.title+" ("+available(b)+" available"+(held?", "+held+" reserved":"")+")")+'</option>'}).join("")+'</select></div></div><button class="btn primary" type="submit">Confirm issue</button></form></div><div class="panel"><h3>Currently issued books</h3>'+table(["Student","Book","Issue date","Due date","Status"],activeLoans().map(function(l){var s=findUser(l.userId),b=findBook(l.bookId),late=daysLate(l.dueDate);return "<tr><td>"+esc(s?s.name:"Unknown")+"</td><td>"+esc(b?b.title:"Unknown")+"</td><td>"+fmtDate(l.issueDate)+"</td><td>"+fmtDate(l.dueDate)+"</td><td>"+badge(late?"Overdue":"Issued",late?"red":"blue")+"</td></tr>"}))+"</div>";
    }
    function returnsPage(){
      if(!isStaff())return deny();return '<div class="page-head"><div><h1>Book returns</h1><p>Record a return and calculate late fees using the configured daily rate of '+money(data.settings.fineRate)+'.</p></div></div><div class="panel"><h3>Open loans</h3>'+table(["Student","Book","Issued","Due date","Overdue days","Estimated fine",""],activeLoans().map(function(l){var s=findUser(l.userId),b=findBook(l.bookId),late=daysLate(l.dueDate);return "<tr><td>"+esc(s?s.name:"Unknown")+"</td><td>"+esc(b?b.title:"Unknown")+"</td><td>"+fmtDate(l.issueDate)+"</td><td>"+fmtDate(l.dueDate)+"</td><td>"+(late||"—")+"</td><td>"+money(fineFor(l))+"</td><td>"+button("Record return","return-book",l.id,"small primary")+"</td></tr>"}))+"</div>";
    }
    function reservationsPage(){
      var u=user(),list=data.reservations.filter(function(r){return u.role!=="student"||r.userId===u.id}).slice().sort(function(a,b){return a.createdAt.localeCompare(b.createdAt)});
      return '<div class="page-head"><div><h1>Reservations</h1><p>Reserve an available copy or join the first-come, first-served waitlist.</p></div></div><div class="panel">'+table(["Queue","Book","Student","Requested","Status",""],list.map(function(r,i){var b=findBook(r.bookId),s=findUser(r.userId),acts=[];if(u.role==="student"&&(r.status==="waiting"||r.status==="ready"||r.status==="reserved"))acts.push(button("Cancel","cancel-reservation",r.id,"small danger"));if(isStaff()&&(r.status==="ready"||r.status==="reserved"))acts.push(button("Issue to student","fulfill-reservation",r.id,"small primary"));return "<tr><td>"+(r.status==="waiting"?i+1:"—")+"</td><td>"+esc(b?b.title:"Deleted book")+"</td><td>"+esc(s?s.name:"Unknown")+"</td><td>"+fmtDate(r.createdAt.slice(0,10))+"</td><td>"+badge(r.status,r.status==="ready"||r.status==="reserved"?"green":r.status==="waiting"?"amber":"")+"</td><td><div class=\"actions\">"+acts.join("")+"</div></td></tr>"}))+"</div>";
    }
    function finesPage(){
      var u=user(),list=data.loans.filter(function(l){return l.fineAmount>0&&(u.role!=="student"||l.userId===u.id)}).sort(function(a,b){return b.issueDate.localeCompare(a.issueDate)});
      return '<div class="page-head"><div><h1>Fine management</h1><p>Late fee formula: overdue days × '+money(data.settings.fineRate)+' per day. Payments are recorded in this browser demo.</p></div></div><div class="panel">'+table(["Student","Book","Returned","Overdue days","Fine","Payment status",""],list.map(function(l){var s=findUser(l.userId),b=findBook(l.bookId);return "<tr><td>"+esc(s?s.name:"Unknown")+"</td><td>"+esc(b?b.title:"Unknown")+"</td><td>"+fmtDate(l.returnDate)+"</td><td>"+esc(l.overdueDays||0)+"</td><td>"+money(l.fineAmount)+"</td><td>"+badge(l.fineStatus||"pending",l.fineStatus==="paid"?"green":"amber")+"</td><td>"+(isStaff()&&l.fineStatus!=="paid"?button("Mark paid","pay-fine",l.id,"small"):"")+"</td></tr>"}))+"</div>";
    }
    function historyPage(){
      var u=user(),list=data.loans.filter(function(l){return u.role!=="student"||l.userId===u.id}).sort(function(a,b){return b.issueDate.localeCompare(a.issueDate)});
      return '<div class="page-head"><div><h1>Borrowing history</h1><p>'+(u.role==="student"?"Your current and returned books.":"Borrowing records for all students.")+'</p></div></div><div class="panel"><div class="filters"><input id="history-search" placeholder="Search student or book..." aria-label="Search borrowing records"><select id="history-status"><option value="">All statuses</option><option value="issued">Issued</option><option value="returned">Returned</option></select></div><div id="history-table">'+historyTable(list)+"</div></div>";
    }
    function historyTable(list){return table(["Book","Student","Issue date","Due date","Return date","Status","Fine"],list.map(function(l){var s=findUser(l.userId),b=findBook(l.bookId),late=l.status==="issued"&&daysLate(l.dueDate)>0;return "<tr><td>"+esc(b?b.title:"Deleted book")+"</td><td>"+esc(s?s.name:"Unknown")+"</td><td>"+fmtDate(l.issueDate)+"</td><td>"+fmtDate(l.dueDate)+"</td><td>"+fmtDate(l.returnDate)+"</td><td>"+badge(late?"Overdue":l.status,late?"red":l.status==="returned"?"green":"blue")+"</td><td>"+(l.fineAmount?money(l.fineAmount):"—")+"</td></tr>"}))}
    function notificationRows(userId,limit){
      var list=data.notifications.filter(function(n){return n.userId===userId}).slice(0,limit||50);return list.length?'<div class="table-wrap"><table><thead><tr><th>Message</th><th>Date</th><th>Status</th></tr></thead><tbody>'+list.map(function(n){return "<tr><td>"+esc(n.message)+"</td><td>"+new Date(n.createdAt).toLocaleString()+"</td><td>"+badge(n.read?"Read":"Unread",n.read?"":"blue")+"</td></tr>"}).join("")+"</tbody></table></div>":'<div class="empty">No notifications yet.</div>';
    }
    function notificationsPage(){
      var u=user();return '<div class="page-head"><div><h1>Notifications</h1><p>In-app reminders and reservation updates; no email is sent by this demo.</p></div><button class="btn" data-action="read-all">Mark all read</button></div><div class="panel">'+notificationRows(u.id)+"</div>";
    }
    function reportsPage(){
      if(!isStaff())return deny();return '<div class="page-head"><div><h1>Library reports</h1><p>Generate current inventory or borrowing report data and export it as CSV.</p></div></div><div class="panel"><div class="report-area"><label class="field" style="margin:0"><span class="muted" style="font-size:12px">Report type</span><select id="report-type"><option value="books">Book inventory</option><option value="loans">Borrowing records</option></select></label><label class="field" style="margin:0"><span class="muted" style="font-size:12px">From issue date</span><input id="report-from" type="date"></label><label class="field" style="margin:0"><span class="muted" style="font-size:12px">To issue date</span><input id="report-to" type="date"></label><button class="btn primary" data-action="generate-report">Generate CSV</button></div><div class="notice">The report includes the records currently stored in this browser profile. PDF export and shared reports require a configured backend.</div><div id="report-summary"></div></div>';
    }
    function settingsPage(){
      if(!canAdmin())return deny();return '<div class="page-head"><div><h1>Library settings</h1><p>These demo settings affect new loans and future fine calculations.</p></div></div><div class="panel"><form id="settings-form"><div class="form-grid">'+field("Borrowing duration (days)","loanDays",data.settings.loanDays,"number")+field("Fine rate per overdue day ($)","fineRate",data.settings.fineRate,"number")+'</div><button class="btn primary" type="submit">Save settings</button></form></div><div class="panel"><h3>Local data</h3><div class="notice warn">Resetting removes the demo data saved in this browser. It cannot be undone.</div><button class="btn danger" data-action="reset-data">Reset demo data</button></div>';
    }
    function profilePage(){
      var u=user(),initials=u.name.split(/\s+/).map(function(part){return part.charAt(0)}).slice(0,2).join("").toUpperCase();
      return '<div class="page-head"><div><p class="eyebrow">ACCOUNT</p><h1>My profile</h1><p>Your student details and contact information.</p></div></div><section class="profile-hero"><div class="profile-avatar">'+esc(initials)+'</div><div><h2>'+esc(u.name)+'</h2><p>Student account <span class="badge green">Active</span></p></div></section><section class="panel profile-panel"><div class="panel-head"><h3>Personal information</h3></div><dl class="profile-details"><div><dt>Student ID</dt><dd>'+esc(u.studentId||"Not set")+'</dd></div><div><dt>Username</dt><dd>'+esc(u.username||u.email)+'</dd></div><div><dt>Email address</dt><dd>'+esc(u.email)+'</dd></div><div><dt>Contact number</dt><dd>'+esc(u.phone||"Not set")+'</dd></div><div><dt>Account type</dt><dd>Student</dd></div></dl></section><section class="panel"><div class="panel-head"><h3>Edit contact information</h3></div><form id="profile-form"><div class="form-grid">'+field("Full name","name",u.name,true)+field("Student ID","studentId",u.studentId||"")+field("Email address","email",u.email,"email")+field("Contact number","phone",u.phone||"")+'</div><button class="btn primary" type="submit">Save profile</button></form></section>';
    }
    function deny(){return '<div class="page-head"><div><h1>Access unavailable</h1><p>This feature is not available for your demo role.</p></div></div>'}
    function registerForm(){root.innerHTML='<div class="login-wrap"><section class="login-card"><div class="brand-mark">▤</div><h1>Create student account</h1><p class="subtle">Create a local demo account. Account data stays in this browser.</p><form id="register-form"><div class="field"><label>Full name</label><input name="name" required></div><div class="field"><label>Student ID</label><input name="studentId" required></div><div class="field"><label>Email address</label><input name="email" type="email" required></div><div class="field"><label>Contact number</label><input name="phone" required></div><div class="field"><label>Password</label><input name="password" type="password" minlength="6" required></div><div class="field"><label>Confirm password</label><input name="confirm" type="password" minlength="6" required></div><button class="btn primary" style="width:100%" type="submit">Register</button></form><p class="subtle" style="text-align:center"><button class="btn small" data-action="back-login">Back to sign in</button></p><div class="warning">This registration is for demonstration only. It does not securely authenticate or store accounts on a server.</div></section></div>'}
    function values(form){var out={};new FormData(form).forEach(function(v,k){out[k]=String(v).trim()});return out}
    function setPage(page){editingId=null;currentPage=page;render();if(window.innerWidth<=680){var s=document.getElementById("sidebar");if(s)s.classList.remove("open")}}
    function doLogin(form){var v=values(form),identifier=v.identifier.toLowerCase(),found=data.users.find(function(x){return (x.email.toLowerCase()===identifier||(x.username||"").toLowerCase()===identifier)&&x.password===v.password&&x.active});if(!found){notify("Username/email or password is incorrect, or the account is inactive.",true);return}session={userId:found.id};localStorage.setItem(SESSION_KEY,JSON.stringify(session));currentPage="dashboard";render()}
    function doRegister(form){var v=values(form),username=v.studentId.toLowerCase();if(v.password!==v.confirm){notify("Passwords do not match.",true);return}if(data.users.some(function(x){return x.email.toLowerCase()===v.email.toLowerCase()})){notify("That email address is already registered.",true);return}if(data.users.some(function(x){return (x.studentId||"").toLowerCase()===username||(x.username||"").toLowerCase()===username})){notify("That student ID or username is already registered.",true);return}var u={id:uid("u"),name:v.name,username:username,studentId:v.studentId,email:v.email,phone:v.phone,password:v.password,role:"student",active:true};data.users.push(u);save();session={userId:u.id};localStorage.setItem(SESSION_KEY,JSON.stringify(session));currentPage="dashboard";notify("Student account created. Use your student ID or email to sign in.");render()}
    function saveBook(form){var v=values(form),id=editingId,b=id&&findBook(id);if(data.books.some(function(x){return x.isbn.toLowerCase()===v.isbn.toLowerCase()&&x.id!==id})){notify("A book with that ISBN already exists.",true);return}var total=parseInt(v.total,10),held=id?activeLoans(id).length+activeReservations(id).length:0;if(!Number.isFinite(total)||total<held){notify("Total quantity cannot be lower than copies already loaned or reserved.",true);return}var rec={id:id||uid("b"),title:v.title,author:v.author,isbn:v.isbn,category:v.category,publisher:v.publisher,year:v.year?Number(v.year):"",description:v.description,total:total};if(b)Object.assign(b,rec);else data.books.unshift(rec);promoteReservation(rec.id);save();notify(b?"Book updated.":"Book added.");setPage("books")}
    function deleteBook(id){var b=findBook(id);if(!b)return;if(activeLoans(id).length||data.reservations.some(function(r){return r.bookId===id&&(r.status==="waiting"||r.status==="ready"||r.status==="reserved")})){notify("Cannot delete a book with active loans or reservations.",true);return}if(!confirm("Delete “"+b.title+"”? This cannot be undone."))return;data.books=data.books.filter(function(x){return x.id!==id});save();notify("Book deleted.");render()}
    function saveStudent(form){var s=findUser(editingId);if(!s)return;var v=values(form);s.name=v.name;s.phone=v.phone;s.active=v.active==="true";save();notify("Student information updated.");setPage("students")}
    function issue(userId,bookId){
      var s=findUser(userId),b=findBook(bookId);
      var reservation=data.reservations.find(function(r){return r.bookId===bookId&&r.userId===userId&&(r.status==="reserved"||r.status==="ready")});
      if(!isStaff()||!s||s.role!=="student"||!s.active||!b||(!reservation&&available(b)<1)){notify("Choose an active student and an available or personally reserved book.",true);return false}
      var due=new Date();due.setDate(due.getDate()+Number(data.settings.loanDays));
      var loan={id:uid("l"),userId:s.id,bookId:b.id,issueDate:today(),dueDate:due.toISOString().slice(0,10),returnDate:null,status:"issued"};
      data.loans.unshift(loan);
      if(reservation)reservation.status="fulfilled";
      save();notify("Book issued to "+s.name+". Due "+fmtDate(loan.dueDate)+".");return true
    }
    function notifyUser(userId,type,key,message){pushNotification(userId,type,key,message)}
    function returnBook(id){var l=data.loans.find(function(x){return x.id===id&&x.status==="issued"});if(!l)return;var late=daysLate(l.dueDate),amount=late*Number(data.settings.fineRate);if(!confirm("Record this return?"+(amount>0?" A fine of "+money(amount)+" will be recorded.":"")))return;l.returnDate=today();l.status="returned";l.overdueDays=late;l.fineAmount=amount;l.fineStatus=amount>0?"pending":"paid";
      var promoted=promoteReservation(l.bookId);
      save();notify("Return recorded"+(amount>0?"; fine: "+money(amount):".")+(promoted?" Next reservation has been notified.":""));render()
    }
    function addReservation(bookId){
      var b=findBook(bookId),u=user();
      if(!u||u.role!=="student"||!b)return;
      if(data.reservations.some(function(r){return r.bookId===bookId&&r.userId===u.id&&(r.status==="waiting"||r.status==="ready"||r.status==="reserved")})){notify("You already have an active reservation for this book.",true);return}
      promoteReservation(bookId);
      var status=available(b)>0?"reserved":"waiting";
      var reservation={id:uid("r"),userId:u.id,bookId:bookId,createdAt:new Date().toISOString(),status:status};
      data.reservations.push(reservation);
      if(status==="reserved")pushNotification(u.id,"reservation","res_"+reservation.id+"_reserved","A copy of "+b.title+" is reserved for you.");
      save();notify(status==="reserved"?"Book reserved. One available copy is now held for you.":"Book unavailable. You have been added to the reservation queue.");render()
    }
    function fulfillReservation(id){var r=data.reservations.find(function(x){return x.id===id&&(x.status==="ready"||x.status==="reserved")});if(!r)return;if(!issue(r.userId,r.bookId))return;render()}
    function payFine(id){var l=data.loans.find(function(x){return x.id===id&&x.fineAmount>0});if(!l)return;if(!confirm("Record payment of "+money(l.fineAmount)+"?"))return;l.fineStatus="paid";l.paidAt=today();save();notify("Fine payment recorded.");render()}
    function csvCell(v){return '"'+String(v==null?"":v).replace(/"/g,'""')+'"'}
    function generateReport(){
      var type=document.getElementById("report-type").value,from=document.getElementById("report-from").value,to=document.getElementById("report-to").value,rows=[],filename;
      if(type==="books"){rows=[["Title","Author","ISBN","Category","Publisher","Year","Total copies","Available copies","Borrowed copies","Reserved copies"]];data.books.forEach(function(b){rows.push([b.title,b.author,b.isbn,b.category,b.publisher,b.year,b.total,available(b),activeLoans(b.id).length,activeReservations(b.id).length])});filename="library-book-inventory.csv"}
      else{rows=[["Student","Student ID","Email","Book","ISBN","Issue date","Due date","Return date","Status","Overdue days","Fine amount","Payment status"]];data.loans.filter(function(l){return(!from||l.issueDate>=from)&&(!to||l.issueDate<=to)}).forEach(function(l){var s=findUser(l.userId),b=findBook(l.bookId),late=l.returnDate?(l.overdueDays||0):daysLate(l.dueDate);rows.push([s?s.name:"Unknown",s?s.studentId:"",s?s.email:"",b?b.title:"Deleted book",b?b.isbn:"",l.issueDate,l.dueDate,l.returnDate||"",l.status,late,l.fineAmount||fineFor(l),l.fineStatus||"—"]) });filename="library-borrowing-report.csv"}
      var csv="\ufeff"+rows.map(function(r){return r.map(csvCell).join(",")}).join("\r\n"),blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
      var summary=document.getElementById("report-summary");if(summary)summary.innerHTML='<div class="notice good">Exported '+(rows.length-1)+' record'+(rows.length===2?"":"s")+' to '+esc(filename)+'.</div>';
    }
    root.addEventListener("submit",function(e){e.preventDefault();var f=e.target;if(f.id==="login-form")doLogin(f);else if(f.id==="register-form")doRegister(f);else if(f.id==="book-form")saveBook(f);else if(f.id==="student-form")saveStudent(f);else if(f.id==="issue-form"){var v=values(f);if(issue(v.userId,v.bookId))setPage("issue")}else if(f.id==="settings-form"){if(!canAdmin())return;var v=values(f),days=Number(v.loanDays),rate=Number(v.fineRate);if(!Number.isInteger(days)||days<1||days>365||!Number.isFinite(rate)||rate<0||rate>1000){notify("Enter a loan duration from 1 to 365 days and a non-negative fine rate up to 1000.",true);return}data.settings={loanDays:days,fineRate:rate};save();notify("Library settings saved.");render()}else if(f.id==="profile-form"){var v=values(f),u=user();if(data.users.some(function(x){return x.id!==u.id&&x.email.toLowerCase()===v.email.toLowerCase()})){notify("That email address is already in use.",true);return}if(data.users.some(function(x){return x.id!==u.id&&x.studentId&&x.studentId.toLowerCase()===v.studentId.toLowerCase()})){notify("That student ID is already in use.",true);return}u.name=v.name;u.studentId=v.studentId;u.email=v.email;u.phone=v.phone;save();notify("Profile saved.");render()}});
    root.addEventListener("click",function(e){
      var el=e.target.closest("[data-action]");if(!el)return;var action=el.getAttribute("data-action"),id=el.getAttribute("data-id"),page=el.getAttribute("data-page");
      if(action==="navigate")setPage(page);else if(action==="register")registerForm();else if(action==="back-login")showLogin();else if(action==="logout"){if(confirm("Sign out of the demo?")){localStorage.removeItem(SESSION_KEY);session=null;showLogin()}}else if(action==="menu"){document.getElementById("sidebar").classList.toggle("open")}else if(action==="new-book"){if(isStaff()){editingId=null;currentPage="book-form";render()}}else if(action==="edit-book"){if(isStaff()){editingId=id;currentPage="book-form";render()}}else if(action==="delete-book"){if(isStaff())deleteBook(id)}else if(action==="edit-student"){if(isStaff()){editingId=id;currentPage="student-form";render()}}else if(action==="return-book"){if(isStaff())returnBook(id)}else if(action==="reserve"){addReservation(id)}else if(action==="cancel-reservation"){var r=data.reservations.find(function(x){return x.id===id&&x.userId===user().id&&(x.status==="waiting"||x.status==="ready"||x.status==="reserved")});if(r&&confirm("Cancel this reservation?")){r.status="cancelled";promoteReservation(r.bookId);save();notify("Reservation cancelled.");render()}}else if(action==="fulfill-reservation"){if(isStaff())fulfillReservation(id)}else if(action==="pay-fine"){if(isStaff())payFine(id)}else if(action==="read-all"){data.notifications.forEach(function(n){if(n.userId===user().id)n.read=true});save();render()}else if(action==="generate-report"){if(isStaff())generateReport()}else if(action==="reset-data"){if(!canAdmin())return;if(confirm("Reset all locally saved demo data? This cannot be undone.")){localStorage.removeItem(DATA_KEY);localStorage.removeItem(SESSION_KEY);session=null;data=seed();save();showLogin();notify("Demo data reset.")}}
    });
    root.addEventListener("input",function(e){
      if(e.target.id==="book-search"||e.target.id==="book-category"){filterBooks()}
      if(e.target.id==="student-search"){var q=e.target.value.toLowerCase();document.getElementById("student-table").innerHTML=studentTable(data.users.filter(function(s){return s.role==="student"&&(s.name+" "+s.studentId+" "+s.email).toLowerCase().indexOf(q)>=0}))}
      if(e.target.id==="history-search"||e.target.id==="history-status"){filterHistory()}
    });
    root.addEventListener("change",function(e){if(e.target.id==="book-category")filterBooks();if(e.target.id==="history-status")filterHistory()});
    function filterBooks(){var q=(document.getElementById("book-search")||{}).value||"",cat=(document.getElementById("book-category")||{}).value||"";q=q.toLowerCase();var list=data.books.filter(function(b){return(!q||(b.title+" "+b.author+" "+b.category+" "+b.isbn).toLowerCase().indexOf(q)>=0)&&(!cat||b.category===cat)});var target=document.getElementById("book-table");if(target)target.innerHTML=table(["Book","Author","ISBN","Category","Copies","Availability","Actions"],bookRows(list))}
    function filterHistory(){var q=(document.getElementById("history-search")||{}).value||"",status=(document.getElementById("history-status")||{}).value||"";q=q.toLowerCase();var list=data.loans.filter(function(l){var s=findUser(l.userId),b=findBook(l.bookId);return(!status||l.status===status)&&(!q||((s?s.name:"")+" "+(s?s.studentId:"")+" "+(b?b.title:"")+" "+(b?b.isbn:"")).toLowerCase().indexOf(q)>=0)});var target=document.getElementById("history-table");if(target)target.innerHTML=historyTable(list)}
    load();
  })();

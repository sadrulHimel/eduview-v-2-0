// log.js - writes permanent activity-log entries (global: Log)
var Log = (function () {
  function today() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var dd = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + dd;
  }

  function dayOf(ts) {
    if (!ts) return '';
    var d = ts.toDate ? ts.toDate() : new Date(ts);
    if (isNaN(d.getTime())) return '';
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var dd = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + dd;
  }

  // Adds a log entry INSIDE a batch. Call batch.commit() yourself.
  // opts: {module, action, targetId, teacherUid, teacherName, summary, before, after, id?}
  function add(batch, ctx, opts) {
    var col = ctx.school.collection('auditLog');
    var ref = opts.id ? col.doc(opts.id) : col.doc();
    batch.set(ref, {
      at: firebase.firestore.FieldValue.serverTimestamp(),
      actorUid: ctx.user.uid,
      actorName: (ctx.staff && ctx.staff.name) || '',
      actorRole: ctx.role || '',
      module: opts.module,
      action: opts.action,
      targetType: opts.targetType || opts.module,
      targetId: opts.targetId,
      teacherUid: opts.teacherUid || '',
      teacherName: opts.teacherName || '',
      summary: String(opts.summary || '').slice(0, 500),
      before: opts.before || null,
      after: opts.after || null
    });
    return ref.id;
  }

  // Plain copy of a diary entry for before/after (no undefined values)
  function snapDiary(e) {
    e = e || {};
    return {
      date: e.date || '',
      className: e.className || '',
      sectionName: e.sectionName || '',
      subjectName: e.subjectName || '',
      classwork: e.classwork || '',
      homework: e.homework || '',
      noClass: !!e.noClass,
      noClassReason: e.noClassReason || ''
    };
  }

  // Edit rule: log only the FIRST edit made on a later day than the submit day.
  // Needs the diary doc fields: timestamp (first submit) and editLogged (set to true when logged).
  function needsEditLog(entry) {
    if (!entry || entry.editLogged) return false;
    var sub = dayOf(entry.timestamp);
    return !!sub && sub !== today();
  }

  return { add: add, snapDiary: snapDiary, needsEditLog: needsEditLog, today: today, dayOf: dayOf };
})();
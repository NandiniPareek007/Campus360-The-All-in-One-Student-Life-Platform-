$(function(){
  let sid = null;

  function appendMsg(role, text){
    const who = role === 'ai' ? 'Interviewer' : 'You';
    const cls = role === 'ai' ? 'ai' : 'me';
    const el = $(`<div class="chat-msg ${cls}"></div>`);
    el.append(`<div class="meta">${who}</div>`);
    el.append(`<div>${text.replace(/\n/g,'<br>')}</div>`);
    $('#chat').append(el);
    $('#chat').scrollTop($('#chat')[0].scrollHeight);
  }

  $('#interview-start').on('submit', function(e){
    e.preventDefault();
    $('#chat').empty();

    const fd = new FormData(this);
    $.ajax({
      url: '/interview_start',
      type: 'POST',
      data: fd,
      contentType: false,
      processData: false,
      success: function(res){
        if(res.error){
          appendMsg('ai', `<b>Error:</b> ${res.error}`);
          return;
        }
        sid = res.sessionId;
        appendMsg('ai', res.message || 'Started');
        $('#interview-reply').show();
      },
      error: function(xhr){
        appendMsg('ai', `<b>Error:</b> ${xhr.responseText || 'Server error'}`);
      }
    });
  });

  $('#interview-reply').on('submit', function(e){
    e.preventDefault();
    if(!sid) return;
    const answer = $(this).find('[name="answer"]').val();
    if(!answer.trim()) return;

    appendMsg('me', answer);
    $(this).find('[name="answer"]').val('');

    const fd = new URLSearchParams();
    fd.append('sessionId', sid);
    fd.append('answer', answer);

    $.ajax({
      url: '/interview_answer',
      type: 'POST',
      data: fd.toString(),
      contentType: 'application/x-www-form-urlencoded; charset=UTF-8',
      success: function(res){
        if(res.error){
          appendMsg('ai', `<b>Error:</b> ${res.error}`);
          return;
        }
        appendMsg('ai', res.message || '');
      },
      error: function(xhr){
        appendMsg('ai', `<b>Error:</b> ${xhr.responseText || 'Server error'}`);
      }
    });
  });

  // Ctrl+Enter to submit answer quickly
  $(document).on('keydown', '#interview-reply [name="answer"]', function(e){
    if(e.ctrlKey && e.key === 'Enter'){
      $('#interview-reply').trigger('submit');
    }
  });
});

$(document).ready(function() {
    $('#inputType').change(function() {
        if ($(this).val() === 'text') {
            $('#text-input-group').show();
            $('#file-input-group').hide();
        } else {
            $('#text-input-group').hide();
            $('#file-input-group').show();
        }
    });

    $('#test-generator-form').submit(function(e) {
        e.preventDefault();
        
        // Display a simulated error as requested
        const errorMessage = `
            <div class="alert alert-danger">
                <strong>Server Error</strong><br>
                Daily token limit exceeded. Please try again tomorrow.
            </div>
        `;
        $('#test-display').html(errorMessage);
    });
});

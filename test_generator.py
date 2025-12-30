import base64
import os
from google import genai
from google.genai import types
import PyPDF2
import docx

def extract_text_from_pdf(pdf_file):
    pdf_reader = PyPDF2.PdfReader(pdf_file)
    text = ""
    for page in pdf_reader.pages:
        text += page.extract_text()
    return text

def extract_text_from_docx(docx_file):
    doc = docx.Document(docx_file)
    text = ""
    for para in doc.paragraphs:
        text += para.text + "\n"
    return text

def generate_test(text, test_type):
    """
    Generates a test using the Gemini API.

    Args:
        text: The input text or topic for the test.
        test_type: The type of test to generate (e.g., "MCQ", "Theory").

    Returns:
        The generated test as a string.
    """
    genai.configure(api_key="AIzaSyCFuNcReiaEuc6T-k7A86kEJB_dFaS_zII")

    model = genai.GenerativeModel("gemini-1.5-flash")
    
    prompt = f"""
    Based on the following text, generate a very hard {test_type} test.
    Each question should have a timer.

    Text:
    {text}
    """

    response = model.generate_content(prompt)

    return response.text

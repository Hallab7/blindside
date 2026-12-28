package football.blindside.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Column(Modifier.fillMaxSize().background(Color(0xFFF6F6F0)).safeDrawingPadding().padding(24.dp)) {
                    Text("Blindside", style = MaterialTheme.typography.headlineLarge, color = Color(0xFF101B20))
                    Text("Your sessions", modifier = Modifier.padding(top = 36.dp), style = MaterialTheme.typography.titleLarge)
                    Text("Sign-in is being prepared for this build.", modifier = Modifier.padding(top = 8.dp))
                }
            }
        }
    }
}

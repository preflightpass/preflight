package app.tidylist

import android.os.Bundle
import androidx.activity.ComponentActivity
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.PurchasesConfiguration

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Purchases.configure(PurchasesConfiguration.Builder(this, "goog_AbCdEfGhIjKlMnOp").build())
    }
}
